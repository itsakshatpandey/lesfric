import type { Router } from 'express';
import type { Model } from 'mongoose';
import { createBoards } from './adapters/boards.js';
import { ChromePdf } from './adapters/chrome-pdf.js';
import { ClaudeCli } from './adapters/claude-cli.js';
import { Ntfy } from './adapters/ntfy.js';
import { Http } from './adapters/http.js';
import { Limiter } from './adapters/limiter.js';
import { Adzuna } from './adapters/remote/adzuna.js';
import { CareerOpsMap } from './adapters/remote/career-ops-map.js';
import { HackerNews } from './adapters/remote/hackernews.js';
import { Himalayas } from './adapters/remote/himalayas.js';
import { Jobicy } from './adapters/remote/jobicy.js';
import { RemoteOk } from './adapters/remote/remoteok.js';
import { Remotive } from './adapters/remote/remotive.js';
import { WeWorkRemotely } from './adapters/remote/wwr.js';
import { YcCompanies, YcRoles } from './adapters/yc.js';
import type { Config } from '../../config/env.js';
import type { Connection } from '../../shared/db/mongo.js';
import type { IdGenerator } from '../../shared/ids/id-generator.js';
import type { Clock } from '../../shared/time/clock.js';
import { createOpenRouter } from './controllers/open.controller.js';
import { createReachRouter } from './controllers/reach.controller.js';
import type { Source } from './domain/types.js';
import { createReachModels } from './models/reach.models.js';
import { MongoReachRepository } from './repositories/mongo/mongo-reach.repository.js';
import { CompaniesService } from './services/companies.service.js';
import { CronService } from './services/cron.service.js';
import { FinderService } from './services/finder.service.js';
import { JobsService } from './services/jobs.service.js';
import { MailService } from './services/mail.service.js';
import { ProfileService } from './services/profile.service.js';
import { ResumesService } from './services/resumes.service.js';
import { RunsService } from './services/runs.service.js';
import { ThinkerService } from './services/thinker.service.js';
import { UpgradeService } from './services/upgrade.service.js';

export interface ReachModuleDeps {
  conn: Connection;
  ids: IdGenerator;
  clock: Clock;
  config: Config;
}

/** Finding jobs, tailoring the resume, applying and tracking. */
export async function createReachModule({
  conn,
  ids,
  clock,
  config,
}: ReachModuleDeps): Promise<{ router: Router; openRouter: Router }> {
  const models = createReachModels(conn);
  await Promise.all((Object.values(models) as Model<unknown>[]).map((model) => model.init()));
  const repository = new MongoReachRepository(models);

  const limiter = new Limiter();
  const http = new Http(limiter);
  const boards = createBoards(http);
  const { ADZUNA_APP_ID: appId, ADZUNA_APP_KEY: appKey } = config;
  const aggregators = [
    new YcRoles(http),
    new YcCompanies(http),
    new Himalayas(http),
    new RemoteOk(http),
    new Remotive(http),
    new Jobicy(http),
    new WeWorkRemotely(http),
    new HackerNews(http),
    new CareerOpsMap(http, boards),
    ...(appId && appKey ? [new Adzuna(http, appId, appKey)] : []),
  ];

  // A feed that only lists new pages still says how many it has.
  const probe = async (source: Source) => {
    const none = {
      get: () => Promise.resolve(new Map<string, string>()),
      put: () => Promise.resolve(),
    };
    return (await boards.list(source, { seen: none, titleFits: () => false })).total;
  };
  const companies = new CompaniesService(repository, ids, probe);
  const runs = new RunsService(repository, companies, ids, clock, config.REACH_AI_ENABLED);

  const finder = new FinderService(repository, runs, boards, aggregators, limiter, ids, clock);

  const claude = new ClaudeCli(
    config.REACH_AI_ENABLED,
    config.REACH_CLAUDE_BIN,
    config.REACH_MODEL,
  );
  const thinker = new ThinkerService(repository, runs, claude, ids, clock);
  const pdfs = new ChromePdf(config.RECORD_BROWSER_CHANNEL);
  const resumes = new ResumesService(repository, thinker, pdfs, ids, clock);
  const jobs = new JobsService(repository, runs, resumes, boards, ids, clock);
  const profile = new ProfileService(repository, jobs, thinker, ids);
  const mail = new MailService(repository, runs, jobs, ids, clock);
  const upgrade = new UpgradeService(repository, companies, jobs, ids);
  const cron = new CronService(
    repository,
    runs,
    upgrade,
    finder,
    jobs,
    new Ntfy(http),
    ids,
    clock,
    config.CORS_ORIGIN,
    mail,
  );

  return {
    router: createReachRouter({
      companies,
      runs,
      finder,
      jobs,
      resumes,
      profile,
      thinker,
      mail,
      upgrade,
    }),
    openRouter: createOpenRouter({ key: config.REACH_CRON_KEY, cron }),
  };
}
