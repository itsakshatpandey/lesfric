/** Module boundary rules. */
const mod = 'apps/api/src/modules';
module.exports = {
  forbidden: [
    { name: 'no-circular', severity: 'error', from: {}, to: { circular: true } },
    {
      name: 'shared-is-leaf',
      severity: 'error',
      from: { path: '^apps/api/src/shared/' },
      to: { path: `^${mod}/` },
    },
    {
      name: 'module-public-api-only',
      comment: 'A top-level module may only import another module through its index.ts',
      severity: 'error',
      from: { path: `^${mod}/([^/]+)/` },
      to: { path: `^${mod}/`, pathNot: [`^${mod}/$1/`, `^${mod}/[^/]+/index\\.ts$`] },
    },
    {
      name: 'record-and-reflect-apart',
      severity: 'error',
      from: { path: `^${mod}/(record|reflect|reach)/` },
      to: { path: `^${mod}/(record|reflect|reach)/`, pathNot: `^${mod}/$1/` },
    },
    {
      name: 'submodule-public-api-only',
      comment: 'A Reflect submodule may only import a sibling through its index.ts',
      severity: 'error',
      from: { path: `^${mod}/reflect/([^/]+)/` },
      to: {
        path: `^${mod}/reflect/[^/]+/`,
        pathNot: [`^${mod}/reflect/$1/`, `^${mod}/reflect/[^/]+/index\\.ts$`],
      },
    },
    {
      name: 'controllers-no-persistence',
      severity: 'error',
      from: { path: '/controllers/' },
      to: { path: ['/repositories/', '/models/', 'node_modules/mongoose'] },
    },
    {
      name: 'services-no-infra',
      severity: 'error',
      from: { path: '/services/' },
      to: {
        path: [
          'node_modules/mongoose',
          'node_modules/express/',
          '/models/',
          '/repositories/mongo/',
        ],
      },
    },
    {
      name: 'mongoose-confined',
      severity: 'error',
      from: {
        path: '^apps/api/src/',
        pathNot: [
          '/models/',
          '/repositories/mongo/',
          '^apps/api/src/shared/db/',
          '/index\\.ts$',
          'composition-root\\.ts$',
          '/http/health\\.ts$',
        ],
      },
      to: { path: 'node_modules/mongoose' },
    },
    {
      name: 'domain-is-pure',
      severity: 'error',
      from: { path: '/domain/' },
      to: { pathNot: ['/domain/', '^apps/api/src/shared/time/dates\\.ts$'] },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
  },
};
