# Intent pass helper for docs/p2p-playbooks/intent-playbook.md. Plain Ruby, no Rails, no DB:
# it only reads a flexi_context dump and the dump's intent.json.
#
#   ruby scripts/flexi_intent.rb status <dump_dir>                 # covered / missing / stale counts
#   ruby scripts/flexi_intent.rb next   <dump_dir> [--module KEY]  # evidence for the next module with work left
#   ruby scripts/flexi_intent.rb flow   <dump_dir>                 # module + workflow intents, for the flow summary
#   ruby scripts/flexi_intent.rb merge  <dump_dir> [patch.json]    # merge intent_patch.json into intent.json
#   ruby scripts/flexi_intent.rb lookup <dump_dir> <words...>      # find objects whose intent/aliases match
#
# <dump_dir> is scripts/boilerplates/company_<id>[_prod]. Large dumps (> 40 datasources) need --module
# or --only key1,key2 on `next`, or --all to take every datasource.
require "json"
require "digest"
require "time"

class FlexiIntent
  MAX_DATASOURCES = 40
  SECTIONS = %w[datasources fields relations views view_templates configuration_engine automations
                automation_triggers automation_actions workflows mapping_templates templates].freeze

  def initialize(dir)
    @dir = dir.chomp("/")
    abort "No dump at #{@dir} (expected datasources.json)" unless File.exist?(File.join(@dir, "datasources.json"))
    @d = SECTIONS.to_h { |s| [s, read(s)] }
  end

  # ── objects ──────────────────────────────────────────────────────────────
  # Every object the pass describes: ref => { module:, record:, evidence: }
  def objects
    @objects ||= begin
      out = {}
      ds_by_id = @d["datasources"].to_h { |x| [x["id"], x] }
      key_of = ->(id) { ds_by_id[id]&.dig("key_attribute") }

      @d["datasources"].each do |ds|
        k = ds["key_attribute"]
        out["datasource:#{k}"] = { module: k, record: ds, evidence: datasource_evidence(ds) }
      end
      @d["fields"].each do |f|
        k = key_of.(f["fx_datasource_id"]) or next
        out["field:#{k}.#{f['key_attribute']}"] = { module: k, record: f, evidence: field_evidence(f, k) }
      end
      @d["workflows"].each do |w|
        target = (w.dig("configuration", "steps") || []).map { |s| s["target_datasource"] }.compact.first
        out["workflow:#{w['key_attribute']}"] = { module: home(target), record: w, evidence: workflow_evidence(w) }
      end
      @d["mapping_templates"].each do |m|
        out["mapping:#{m['key_attribute']}"] = { module: home(m["target_datasource"]), record: m, evidence: mapping_evidence(m) }
      end
      automations.each do |a|
        src = a[:triggers].map { |t| trigger_ds(t) }.compact.first
        out["automation:#{a[:record]['id']}"] = { module: home(src), record: a, evidence: automation_evidence(a) }
      end
      @d["view_templates"].each do |v|
        out["button:#{v['id']}"] = { module: key_of.(v["fx_datasource_id"]) || "_other", record: v, evidence: view_template_evidence(v) }
      end
      @d["configuration_engine"].each do |c|
        k = c["resource_type"] == "FxDatasource" ? key_of.(c["resource_id"]) : nil
        out["rule:#{c['id']}"] = { module: k || "_other", record: c, evidence: rule_evidence(c, k) }
      end
      @d["relations"].each do |r|
        out["relation:#{r['id']}"] = { module: key_of.(r["primary_datasource_id"]) || "_other", record: r, evidence: relation_evidence(r, key_of) }
      end
      out.each_value { |o| o[:hash] = hash_of(o[:record]) }
      out
    end
  end

  # ── commands ─────────────────────────────────────────────────────────────
  def status
    st = coverage
    puts "Intent coverage for #{@dir}"
    puts "  objects: #{objects.size}   described: #{st[:ok].size}   missing: #{st[:missing].size}   stale: #{st[:stale].size}"
    puts "  flow summary: #{intent_file['flow'].to_s.empty? ? 'missing' : 'present'}"
    by_mod = (st[:missing] + st[:stale]).group_by { |r| objects[r][:module] }
    by_mod.sort_by { |m, rs| [-rs.size, m.to_s] }.first(25).each { |m, rs| puts "  #{m}: #{rs.size} to do" }
    write_stale(st[:stale])
  end

  def next_module(only: nil, mod: nil, all: false)
    st = coverage
    todo = st[:missing] + st[:stale]
    write_stale(st[:stale])
    if mod.nil? && only.nil? && !all && @d["datasources"].size > MAX_DATASOURCES
      abort "This dump has #{@d['datasources'].size} datasources. Pass --module KEY, --only k1,k2 or --all."
    end
    todo.select! { |r| objects[r][:module] == mod } if mod
    todo.select! { |r| only.include?(objects[r][:module]) } if only
    if todo.empty?
      puts JSON.pretty_generate({ done: true, remaining: 0, next_step: intent_file["flow"].to_s.empty? ? "Run `flow` and write the flow summary." : "Nothing left." })
      return
    end
    # The module with the most work, its datasource first, then everything else in it (capped per call).
    m = mod || todo.group_by { |r| objects[r][:module] }.max_by { |_, rs| rs.size }.first
    refs = todo.select { |r| objects[r][:module] == m }.sort_by { |r| [ref_order(r), r] }.first(60)
    known = intent_file["objects"].select { |r, _| objects.dig(r, :module) == m && !refs.include?(r) }.transform_values { |v| v["intent"] }
    puts JSON.pretty_generate({
      module: m,
      module_context: refs.include?("datasource:#{m}") ? "see datasource:#{m} below" : objects["datasource:#{m}"]&.dig(:evidence),
      already_described_here: known.first(40).to_h,
      to_describe: refs.to_h { |r| [r, objects[r][:evidence]] },
      left_in_module_after_this: [todo.count { |r| objects[r][:module] == m } - refs.size, 0].max,
      left_overall_after_this: todo.size - refs.size,
    })
  end

  def flow
    f = intent_file["objects"]
    mods = @d["datasources"].map { |ds| { key: ds["key_attribute"], name: ds["name"], intent: f.dig("datasource:#{ds['key_attribute']}", "intent") } }
    wfs = @d["workflows"].map { |w| { ref: "workflow:#{w['key_attribute']}", name: w["name"], intent: f.dig("workflow:#{w['key_attribute']}", "intent"), targets: (w.dig("configuration", "steps") || []).map { |s| s["target_datasource"] }.compact.uniq } }
    puts JSON.pretty_generate({ modules: mods, workflows: wfs, current_flow: intent_file["flow"] })
  end

  def merge(patch_path)
    patch_path ||= File.join(@dir, "intent_patch.json")
    abort "No patch at #{patch_path}" unless File.exist?(patch_path)
    patch = JSON.parse(File.read(patch_path))
    file = intent_file
    unknown = []
    bad = []
    (patch["objects"] || {}).each do |ref, v|
      unless objects.key?(ref)
        unknown << ref
        next
      end
      intent = v.is_a?(String) ? v : v["intent"].to_s
      if intent.strip.empty? || intent.length > 400
        bad << ref
        next
      end
      file["objects"][ref] = {
        "intent" => intent.strip,
        "aliases" => (v.is_a?(Hash) ? Array(v["aliases"]) : []).map(&:to_s).reject(&:empty?).uniq.first(8),
        "confidence" => (v.is_a?(Hash) && %w[high medium low].include?(v["confidence"]) ? v["confidence"] : "medium"),
        "hash" => objects[ref][:hash],
      }
    end
    file["flow"] = patch["flow"].to_s.strip if patch["flow"].to_s.strip != ""
    file["glossary"] = (file["glossary"] || {}).merge(patch["glossary"]) if patch["glossary"].is_a?(Hash)
    file["company"] = File.basename(@dir)
    file["updated_at"] = Time.now.utc.iso8601
    st = coverage(file)
    file["stale"] = st[:stale]
    File.write(intent_path, JSON.pretty_generate(file))
    File.delete(patch_path) if patch_path == File.join(@dir, "intent_patch.json")
    puts "Merged #{(patch['objects'] || {}).size - unknown.size - bad.size} intents into #{intent_path}."
    puts "  Unknown refs (not in the dump, skipped): #{unknown.join(', ')}" if unknown.any?
    puts "  Empty or too long (skipped): #{bad.join(', ')}" if bad.any?
    puts "  Left: #{st[:missing].size} missing, #{st[:stale].size} stale. Flow summary: #{file['flow'].to_s.empty? ? 'missing' : 'present'}."
  end

  def lookup(words)
    terms = words.map(&:downcase)
    hits = intent_file["objects"].map do |ref, v|
      hay = ([ref, v["intent"]] + Array(v["aliases"])).join(" ").downcase
      score = terms.count { |t| hay.include?(t) }
      [ref, v, score]
    end
    phrase = terms.join(" ")
    (intent_file["glossary"] || {}).each do |term, refs|
      next unless phrase.include?(term.downcase) || terms.any? { |t| term.downcase.include?(t) }
      Array(refs).each do |r|
        hit = hits.find { |h| h[0] == r }
        hit ? hit[2] += 2 : (hits << [r, intent_file["objects"][r] || { "intent" => "(glossary: #{term})" }, 2])
      end
    end
    hits.select { |_, _, s| s.positive? }.sort_by { |_, _, s| -s }.first(25).each do |ref, v, s|
      puts "#{s}  #{ref}  —  #{v['intent']}#{v['aliases']&.any? ? "  [#{v['aliases'].join(', ')}]" : ''}"
    end
  end

  # ── evidence ─────────────────────────────────────────────────────────────
  private

  def datasource_evidence(ds)
    k = ds["key_attribute"]
    cfg = (ds["configuration"] || {}).to_h { |key, v| [key, key == "status_rules" ? trim(v, 600) : v] }
    {
      name: ds["name"], key: k, id: ds["id"],
      line_items: @d["datasources"].select { |o| o.dig("configuration", "primary_child_datasource") == k || false }.map { |o| o["key_attribute"] } + children_of(k),
      parent: parent_of(k),
      configuration: cfg,
      status_options: status_options(ds),
      counts: { fields: @d["fields"].count { |f| f["fx_datasource_id"] == ds["id"] }, buttons: @d["view_templates"].count { |v| v["fx_datasource_id"] == ds["id"] } },
      created_by_workflows: @d["workflows"].select { |w| (w.dig("configuration", "steps") || []).any? { |s| s["target_datasource"] == k } }.map { |w| w["key_attribute"] },
    }.compact
  end

  def field_evidence(f, ds_key)
    w = widget_for(ds_key, f["key_attribute"])
    {
      name: f["name"], key: f["key_attribute"], type: f["data_type"],
      options: w&.dig("meta_data", "options") || f.dig("field_type", "options"),
      on_form: w ? { order: w.dig("configuration", "order"), read_only: w.dig("configuration", "read_only"), hidden: w.dig("configuration", "hidden"), set_by: (w["meta_data"] || {}).select { |k, _| k.end_with?("_by") }.then { |h| h.empty? ? nil : h } }.compact : nil,
      validations: f["validations"].nil? || f["validations"].empty? ? nil : f["validations"],
      used_in: used_in(ds_key, f["key_attribute"]),
    }.compact
  end

  def workflow_evidence(w)
    k = w["key_attribute"]
    {
      name: w["name"], key: k,
      steps: (w.dig("configuration", "steps") || []).map { |s| { action: s["action"], target: s["target_datasource"], mapping: s["mapping_template"], skips: s["skip_keys"]&.size }.compact },
      started_by: started_by(k),
    }
  end

  def mapping_evidence(m)
    pairs = m["mappings"] || {}
    {
      name: m["name"], key: m["key_attribute"], target: m["target_datasource"],
      pairs: pairs.size, sample: pairs.first(15).to_h { |t, s| [t, s.is_a?(String) ? s : s.to_json[0, 60]] },
      renamed: pairs.select { |t, s| s.is_a?(String) && s != t }.first(10).to_h,
      transformations: m["transformations"],
      used_by_workflows: @d["workflows"].select { |w| (w.dig("configuration", "steps") || []).any? { |s| s["mapping_template"] == m["key_attribute"] } }.map { |w| w["key_attribute"] },
    }
  end

  def automation_evidence(a)
    r = a[:record]
    {
      name: r["name"], description: r["description"],
      when: a[:triggers].map { |t| { event: t["event_type"], conditions: t["conditions"] } },
      then: a[:actions].map { |x| { action: x["action_type"], params: trim(x["parameters"], 300) } },
      buttons: @d["view_templates"].select { |v| v["settings"].to_json.include?(uuid_hint(r)) }.map { |v| v["name"] }.first(5),
    }.compact
  end

  def view_template_evidence(v)
    s = v["settings"] || {}
    {
      name: v["name"], type: v["view_type"],
      action: trim(s["action"], 300),
      shown_when: trim(s["condition"], 300),
      gate: s["enabled"],
      title: s["title"], body: s["body"]&.to_s&.slice(0, 200),
      options: s["options"]&.map { |o| o["label"] } || s["buttons"]&.map { |o| o["label"] },
    }.compact
  end

  def rule_evidence(c, ds_key)
    { key: c["config_key"], on: ds_key, description: c["description"], handler: c["function_handler"], schema: trim(c["config_schema"], 400) }
  end

  def relation_evidence(r, key_of)
    fid = @d["fields"].to_h { |f| [f["id"], f["key_attribute"]] }
    { name: r["name"], type: r["relation_type"], from: "#{key_of.(r['primary_datasource_id'])}.#{fid[r['primary_field_id']]}", to: "#{key_of.(r['related_datasource_id'])}.#{fid[r['related_field_id']]}" }
  end

  # ── helpers ──────────────────────────────────────────────────────────────
  def read(name)
    path = File.join(@dir, "#{name}.json")
    File.exist?(path) ? (JSON.parse(File.read(path)) || []) : []
  rescue JSON::ParserError
    []
  end

  def intent_path = File.join(@dir, "intent.json")

  def intent_file
    @intent_file ||= File.exist?(intent_path) ? JSON.parse(File.read(intent_path)) : { "objects" => {} }
    @intent_file["objects"] ||= {}
    @intent_file
  end

  def coverage(file = intent_file)
    have = file["objects"] || {}
    missing = objects.keys.reject { |r| have.key?(r) }
    stale = objects.keys.select { |r| have.key?(r) && have[r]["hash"] != objects[r][:hash] }
    { ok: objects.keys - missing - stale, missing: missing, stale: stale }
  end

  def write_stale(stale)
    return unless File.exist?(intent_path)
    file = intent_file
    return if file["stale"] == stale
    file["stale"] = stale
    File.write(intent_path, JSON.pretty_generate(file))
  end

  def hash_of(record) = Digest::SHA1.hexdigest(JSON.generate(deep_sort(record)))[0, 12]

  def deep_sort(v)
    case v
    when Hash then v.keys.sort_by(&:to_s).to_h { |k| [k, deep_sort(v[k])] }
    when Array then v.map { |x| deep_sort(x) }
    else v
    end
  end

  def automations
    @automations ||= @d["automations"].map do |a|
      { "id" => a["id"], record: a,
        triggers: @d["automation_triggers"].select { |t| t["fx_automation_id"] == a["id"] },
        actions: @d["automation_actions"].select { |x| x["fx_automation_id"] == a["id"] }.sort_by { |x| x["sequence"].to_i } }
    end.map { |a| a.merge(record: a[:record]) }
  end

  def trigger_ds(t)
    c = t["conditions"] || {}
    c["source_datasource"] || c.dig("equals", "datasource_key_attribute") || c["related_datasource"]
  end

  # Line items are described under their own datasource; anything else attaches to the datasource it names.
  def home(key) = key && @d["datasources"].any? { |x| x["key_attribute"] == key } ? key : "_other"

  def children_of(k)
    ids = @d["datasources"].to_h { |x| [x["id"], x["key_attribute"]] }
    @d["relations"].select { |r| r["relation_type"] == "one_to_many" && ids[r["related_datasource_id"]] == k && ids[r["primary_datasource_id"]].to_s.include?("line") }.map { |r| ids[r["primary_datasource_id"]] }.uniq
  end

  def parent_of(k)
    @d["datasources"].find { |x| x.dig("configuration", "primary_child_datasource") == k }&.dig("key_attribute")
  end

  def status_options(ds)
    widget_for(ds["key_attribute"], "status")&.dig("meta_data", "options")
  end

  def widget_for(ds_key, field_key)
    ds = @d["datasources"].find { |x| x["key_attribute"] == ds_key } or return nil
    tpl = @d["templates"].find { |t| ["buyer_", "seller_", "vendor_", ""].any? { |p| t["name"].to_s == "#{p}#{ds['name']}" || t["name"].to_s.start_with?("#{p}#{ds['name']} (") } }
    tpl&.dig("widgets", field_key)
  end

  # Where a field key shows up: mappings, automation conditions/actions, buttons, config rules, views.
  def used_in(ds_key, key)
    pat = /"#{Regexp.escape(key)}"/
    hits = []
    @d["mapping_templates"].each { |m| hits << "mapping:#{m['key_attribute']}" if (m["mappings"] || {}).to_json.match?(pat) }
    automations.each { |a| hits << "automation:#{a[:record]['id']}" if (a[:triggers] + a[:actions]).to_json.match?(pat) }
    ds_id = @d["datasources"].find { |x| x["key_attribute"] == ds_key }&.dig("id")
    @d["view_templates"].each { |v| hits << "button:#{v['id']}" if v["fx_datasource_id"] == ds_id && v["settings"].to_json.match?(pat) }
    @d["configuration_engine"].each { |c| hits << "rule:#{c['id']}" if c.to_json.match?(pat) }
    hits.first(12)
  end

  def started_by(wf_key)
    by = []
    @d["view_templates"].each { |v| by << "button:#{v['id']} (#{v['name']})" if v["settings"].to_json.include?("workflow_key=#{wf_key}") }
    @d["datasources"].each { |ds| (ds["configuration"] || {}).each { |k, val| by << "config #{ds['key_attribute']}.#{k}" if val == wf_key } }
    automations.each { |a| by << "automation:#{a[:record]['id']} (#{a[:record]['name']})" if a[:actions].any? { |x| x.dig("parameters", "workflow_key") == wf_key } }
    by
  end

  def uuid_hint(r) = "\"__no_uuid_in_dump_#{r['id']}__\"" # the dump has no automation uuid, so buttons link by name only

  def ref_order(ref) = %w[datasource field button automation workflow mapping rule relation].index(ref.split(":").first) || 9

  def trim(v, n)
    return nil if v.nil? || v == {} || v == []
    s = v.to_json
    s.length > n ? "#{s[0, n]}…" : v
  end
end

cmd, dir, *rest = ARGV
unless %w[status next flow merge lookup].include?(cmd) && dir
  puts File.read(__FILE__).lines.take_while { |l| l.start_with?("#") }.join
  exit 1
end
fi = FlexiIntent.new(dir)
opt = ->(name) { (i = rest.index(name)) ? rest[i + 1] : nil }
case cmd
when "status" then fi.status
when "next" then fi.next_module(mod: opt.("--module"), only: opt.("--only")&.split(","), all: rest.include?("--all"))
when "flow" then fi.flow
when "merge" then fi.merge(rest.first)
when "lookup" then fi.lookup(rest)
end
