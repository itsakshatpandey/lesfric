import type { Source } from '../domain/types.js';
import type { Detail, JobBoard, ListOptions, Listing, Posting } from '../ports.js';
import { AshbyBoard } from './ashby.js';
import { EightfoldBoard } from './eightfold.js';
import { GreenhouseBoard } from './greenhouse.js';
import type { Http } from './http.js';
import { LeverBoard } from './lever.js';
import { OracleBoard } from './oracle.js';
import { AmazonBoard } from './sites/amazon.js';
import { AppleBoard } from './sites/apple.js';
import { AtlassianBoard } from './sites/atlassian.js';
import { DeShawBoard } from './sites/deshaw.js';
import { GoogleBoard } from './sites/google.js';
import { ServiceNowBoard } from './sites/servicenow.js';
import { UberBoard } from './sites/uber.js';
import { WorkdayBoard } from './workday.js';

/** Sends each source to the reader for its kind. */
export function createBoards(http: Http): JobBoard {
  const kinds = {
    greenhouse: new GreenhouseBoard(http),
    lever: new LeverBoard(http),
    ashby: new AshbyBoard(http),
    workday: new WorkdayBoard(http),
    oracle: new OracleBoard(http),
    eightfold: new EightfoldBoard(http),
  };
  const sites = {
    amazon: new AmazonBoard(http),
    google: new GoogleBoard(http),
    apple: new AppleBoard(http),
    uber: new UberBoard(http),
    atlassian: new AtlassianBoard(http),
    deshaw: new DeShawBoard(http),
    servicenow: new ServiceNowBoard(http),
  };
  const pick = (source: Source): JobBoard => {
    if (source.kind === 'manual') throw new Error('This company has no feed to read');
    return source.kind === 'site' ? sites[source.site] : kinds[source.kind];
  };
  return {
    list: (source: Source, options?: ListOptions): Promise<Listing> =>
      pick(source).list(source, options),
    detail: (source: Source, posting: Posting): Promise<Detail> =>
      pick(source).detail(source, posting),
  };
}
