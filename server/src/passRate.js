export function axePassRate(result) {
  const passed = countNodes(result?.passes);
  const failed = countNodes(result?.violations);
  const total = passed + failed;
  return {
    passed,
    failed,
    rate: total === 0 ? null : Math.round((passed / total) * 100),
  };
}

function countNodes(rules) {
  let count = 0;
  for (const rule of rules || []) {
    const nodes = Array.isArray(rule?.nodes) ? rule.nodes.length : 0;
    count += nodes || 1;
  }
  return count;
}
