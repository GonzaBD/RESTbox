function resolveVariables(text, scope) {
  if (!text) return text;
  return text.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_m, key) => {
    const k = key.trim();
    const lookup = (arr) => (arr || []).find(v => v.enabled !== false && v.key === k)?.value;
    let val = lookup(scope.local);
    if (val === undefined) val = lookup(scope.temp);
    if (val === undefined) val = lookup(scope.environment);
    if (val === undefined) val = lookup(scope.collection);
    if (val === undefined) val = lookup(scope.globals);
    return val !== undefined ? val : `{{${k}}}`;
  });
}
module.exports = { resolveVariables };
