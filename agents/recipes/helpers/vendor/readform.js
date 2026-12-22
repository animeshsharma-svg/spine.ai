// READ A FORM AS THE SCREEN SHOWS IT (Playwright snippet for browser_run_code_unsafe): every field label with its kind
// (text / dropdown / radio / upload), its value and whether it is read-only. Open the form first, then run this.
async (page) => {
  return await page.evaluate(() => {
    const out = [];
    const all = Array.from(document.querySelectorAll('body *')).filter((e) => e.children.length === 0 || e.childNodes.length === 1);
    const isLabel = (e) => { const t = (e.innerText || '').trim(); return t && t.length < 60 && /\*?$/.test(t); };
    const seen = new Set();
    // field labels as they appear: the text nodes that end the label block, followed by an input/select in the same field box
    const labels = Array.from(document.querySelectorAll('body *')).filter((e) => { if (e.children.length) return false; const t = (e.textContent || '').trim(); return t.length > 1 && t.length < 60; });
    for (const l of labels) {
      let box = l.parentElement; let field = null;
      for (let i = 0; i < 6 && box; i++) { const ins = box.querySelectorAll('input:not([type=hidden]):not([type=file]), textarea, .ant-select, [role=radiogroup], .ant-radio-group, .ant-upload'); if (ins.length) { field = box; break; } box = box.parentElement; }
      if (!field || seen.has(field)) continue;
      const first = field.querySelector('input:not([type=hidden]):not([type=file]), textarea, .ant-select, .ant-radio-group, .ant-upload');
      // the label must come before the control in the box
      if (!(l.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
      const nOwn = field.querySelectorAll('input:not([type=hidden]):not([type=file]):not([type=radio]), textarea, .ant-select').length;
      if (nOwn > 2) continue;
      seen.add(field);
      const name = (l.textContent || '').trim().replace(/\*$/, '');
      let value = '', kind = '', ro = false;
      const sel = field.querySelector('.ant-select');
      const radios = field.querySelectorAll('input[type=radio]');
      const inp = field.querySelector('input:not([type=hidden]):not([type=file]):not([type=radio]):not([role=combobox]):not(.ant-select-selection-search-input), textarea');
      if (radios.length) { kind = 'radio'; const c = Array.from(radios).find((r) => r.checked); value = c ? (c.closest('label')?.innerText || 'checked').trim() : ''; ro = Array.from(radios).every((r) => r.disabled); }
      else if (sel) { kind = 'dropdown'; const it = sel.querySelector('.ant-select-selection-item, .ant-select-selection-selected-value'); value = it ? (it.getAttribute('title') || it.innerText || '').trim() : ''; ro = sel.classList.contains('ant-select-disabled'); }
      else if (inp) { kind = 'text'; value = inp.value; ro = inp.readOnly || inp.disabled; }
      else if (field.querySelector('.ant-upload')) { kind = 'upload'; }
      out.push({ name, kind, value, ro });
    }
    return out;
  });
}
