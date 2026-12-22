((parts) => {
  const sheet = (globalThis.kiteHidden ??= new CSSStyleSheet());
  while (sheet.cssRules.length) sheet.deleteRule(0);
  for (const part of parts) {
    try { sheet.insertRule(`${part} { display: none !important; }`, sheet.cssRules.length); } catch { continue; }
  }
  if (!document.adoptedStyleSheets.includes(sheet)) document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  return sheet.cssRules.length;
})
