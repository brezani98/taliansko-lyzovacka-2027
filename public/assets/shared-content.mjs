export async function savedAdditions(api, scopes) {
  const { entries } = await api('/content?' + new URLSearchParams({ scopes: scopes.join(',') }));
  return entries.filter(({ id }) => !id.startsWith('base-'));
}
