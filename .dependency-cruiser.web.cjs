/** Module and layer boundaries for the web app. Mirrors the backend rules. */
const src = 'apps/web/src';
const mod = `${src}/modules`;
module.exports = {
  forbidden: [
    { name: 'no-circular', severity: 'error', from: {}, to: { circular: true } },
    {
      name: 'shared-is-leaf',
      severity: 'error',
      from: { path: `^${src}/shared/` },
      to: { path: [`^${mod}/`, `^${src}/app/`] },
    },
    {
      name: 'module-public-api-only',
      severity: 'error',
      from: { path: `^${mod}/([^/]+)/` },
      to: { path: `^${mod}/`, pathNot: [`^${mod}/$1/`, `^${mod}/[^/]+/index\\.ts$`] },
    },
    {
      name: 'submodule-public-api-only',
      severity: 'error',
      from: { path: `^${mod}/reflect/([^/]+)/` },
      to: {
        path: `^${mod}/reflect/[^/]+/`,
        pathNot: [`^${mod}/reflect/$1/`, `^${mod}/reflect/[^/]+/index\\.ts$`],
      },
    },
    {
      name: 'modules-do-not-import-app',
      severity: 'error',
      from: { path: `^${mod}/` },
      to: { path: `^${src}/app/` },
    },
    {
      name: 'views-no-api-implementation',
      comment: 'Pages and components go through hooks',
      severity: 'error',
      from: { path: '/(pages|components)/' },
      to: { path: '/api/http-' },
    },
    {
      name: 'api-no-react',
      severity: 'error',
      from: { path: `^${mod}/.*/api/` },
      to: { path: 'node_modules/react' },
    },
    {
      name: 'domain-is-pure',
      severity: 'error',
      from: { path: '/domain/' },
      to: { path: ['node_modules/react', '/api/', '/hooks/', '/components/', '/pages/'] },
    },
  ],
  options: { doNotFollow: { path: 'node_modules' }, tsPreCompilationDeps: true },
};
