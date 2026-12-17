import * as c from '@lesfric/contracts';
import { z } from 'zod';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

interface Route {
  method: Method;
  path: string;
  tag: string;
  summary: string;
  body?: z.ZodType;
  query?: z.ZodType;
  status: number;
  response?: z.ZodType;
  public?: boolean;
}

const G = '/reflect/commit/goals';
const T = '/reflect/commit/tasks';
const goal = c.GoalResponseSchema;
const task = c.TaskResponseSchema;
const conflict = c.DeadlineConflictQuerySchema;
const H = '/reflect/chronicle';
const entry = c.EntryResponseSchema;
const category = c.CategoryResponseSchema;
const tag = 'Chronicle';

const chronicle: Route[] = [
  {
    method: 'get',
    path: `${H}/categories`,
    tag,
    summary: 'List categories',
    status: 200,
    response: z.array(category),
  },
  {
    method: 'post',
    path: `${H}/categories`,
    tag,
    summary: 'Create a category',
    body: c.CreateCategoryRequestSchema,
    status: 201,
    response: category,
  },
  {
    method: 'patch',
    path: `${H}/categories/{id}`,
    tag,
    summary: 'Rename, recolour or archive a category',
    body: c.PatchCategoryRequestSchema,
    status: 200,
    response: category,
  },
  {
    method: 'delete',
    path: `${H}/categories/{id}`,
    tag,
    summary: 'Delete a category',
    status: 204,
  },
  {
    method: 'get',
    path: `${H}/entries`,
    tag,
    summary: 'Entries overlapping a range of local dates',
    query: c.EntryListQuerySchema,
    status: 200,
    response: z.array(entry),
  },
  {
    method: 'post',
    path: `${H}/entries`,
    tag,
    summary: 'Log a time entry',
    body: c.CreateEntryRequestSchema,
    status: 201,
    response: entry,
  },
  {
    method: 'patch',
    path: `${H}/entries/{id}`,
    tag,
    summary: 'Edit a time entry',
    body: c.PatchEntryRequestSchema,
    status: 200,
    response: entry,
  },
  { method: 'delete', path: `${H}/entries/{id}`, tag, summary: 'Delete a time entry', status: 204 },
  {
    method: 'get',
    path: `${H}/timer`,
    tag,
    summary: 'The running timer, if any',
    status: 200,
    response: c.TimerResponseSchema,
  },
  {
    method: 'post',
    path: `${H}/timer`,
    tag,
    summary: 'Start a timer (stops the running one)',
    body: c.StartTimerRequestSchema,
    status: 201,
    response: entry,
  },
  {
    method: 'post',
    path: `${H}/timer/stop`,
    tag,
    summary: 'Stop the running timer',
    body: c.StopTimerRequestSchema,
    status: 200,
    response: entry,
  },
  { method: 'delete', path: `${H}/timer`, tag, summary: 'Discard the running timer', status: 204 },
  {
    method: 'post',
    path: `${H}/entries/{id}/resolve-overlaps`,
    tag,
    summary: 'Keep this entry and cut its time out of the others',
    status: 200,
    response: c.ResolveOverlapsResponseSchema,
  },
  {
    method: 'post',
    path: `${H}/overlap-undos/{id}`,
    tag,
    summary: 'Undo an overlap resolution',
    status: 204,
  },
  {
    method: 'get',
    path: `${H}/task-totals`,
    tag,
    summary: 'Total time tracked against each task',
    status: 200,
    response: c.TaskTotalsResponseSchema,
  },
  {
    method: 'get',
    path: `${H}/goals/{id}/stats`,
    tag,
    summary: 'Time spent on a goal and its sub-goals',
    query: c.StatsQuerySchema,
    status: 200,
    response: c.GoalStatsResponseSchema,
  },
];

const K = '/reflect/capture';
const cap = (
  method: Method,
  path: string,
  summary: string,
  status: number,
  rest: Partial<Route> = {},
): Route => ({ method, path: `${K}${path}`, tag: 'Capture', summary, status, ...rest });

const feeling = c.FeelingResponseSchema;
const thought = c.ThoughtResponseSchema;
const feelingType = c.FeelingTypeResponseSchema;
const capture: Route[] = [
  cap('get', '/feeling-types', 'List feeling categories', 200, { response: z.array(feelingType) }),
  cap('post', '/feeling-types', 'Create a feeling category', 201, {
    body: c.CreateFeelingTypeRequestSchema,
    response: feelingType,
  }),
  cap('patch', '/feeling-types/{id}', 'Edit a feeling category', 200, {
    body: c.PatchFeelingTypeRequestSchema,
    response: feelingType,
  }),
  cap('delete', '/feeling-types/{id}', 'Delete an unused feeling category', 204),
  cap('get', '/feelings', 'List feelings, by date range, person or event', 200, {
    query: c.CaptureListQuerySchema,
    response: z.array(feeling),
  }),
  cap('post', '/feelings', 'Log a feeling', 201, {
    body: c.CreateFeelingRequestSchema,
    response: feeling,
  }),
  cap('patch', '/feelings/{id}', 'Edit a feeling', 200, {
    body: c.PatchFeelingRequestSchema,
    response: feeling,
  }),
  cap('delete', '/feelings/{id}', 'Delete a feeling', 204),
  cap('get', '/thoughts', 'List thoughts, by date range, person or event', 200, {
    query: c.CaptureListQuerySchema,
    response: z.array(thought),
  }),
  cap('post', '/thoughts', 'Write a thought', 201, {
    body: c.CreateThoughtRequestSchema,
    response: thought,
  }),
  cap('patch', '/thoughts/{id}', 'Edit a thought', 200, {
    body: c.PatchThoughtRequestSchema,
    response: thought,
  }),
  cap('delete', '/thoughts/{id}', 'Delete a thought', 204),
  cap('get', '/events', 'List events', 200, {
    query: c.EventListQuerySchema,
    response: z.array(c.EventResponseSchema),
  }),
  cap('get', '/events/{id}', 'Get an event', 200, { response: c.EventResponseSchema }),
  cap('post', '/events', 'Add an event', 201, {
    body: c.CreateEventRequestSchema,
    response: c.EventResponseSchema,
  }),
  cap('patch', '/events/{id}', 'Edit an event', 200, {
    body: c.PatchEventRequestSchema,
    response: c.EventResponseSchema,
  }),
  cap('delete', '/events/{id}', 'Delete an event; its thoughts and feelings stay', 204),
  cap('get', '/journals', 'List journal pages', 200, {
    query: c.JournalListQuerySchema,
    response: z.array(c.JournalResponseSchema),
  }),
  cap('put', '/journals/{categoryId}/{date}', 'Write a category’s page for a day', 200, {
    body: c.WriteDayTextRequestSchema,
    response: c.JournalResponseSchema,
  }),
  cap('delete', '/journals/{categoryId}/{date}', 'Delete a journal page', 204),
  cap('get', '/plans', 'List plans', 200, {
    query: c.PlanListQuerySchema,
    response: z.array(c.PlanResponseSchema),
  }),
  cap('put', '/plans/{date}', 'Write the plan for a day', 200, {
    body: c.WriteDayTextRequestSchema,
    response: c.PlanResponseSchema,
  }),
  cap('delete', '/plans/{date}', 'Delete the plan for a day', 204),
  cap('get', '/progress', 'List progress notes', 200, {
    query: c.ProgressListQuerySchema,
    response: z.array(c.ProgressResponseSchema),
  }),
  cap('post', '/progress', 'Add a progress note', 201, {
    body: c.CreateProgressRequestSchema,
    response: c.ProgressResponseSchema,
  }),
  cap('patch', '/progress/{id}', 'Edit a progress note', 200, {
    body: c.PatchProgressRequestSchema,
    response: c.ProgressResponseSchema,
  }),
  cap('delete', '/progress/{id}', 'Delete a progress note', 204),
];

const routes: Route[] = [
  ...chronicle,
  ...capture,
  {
    method: 'get',
    path: '/health',
    tag: 'Platform',
    summary: 'Health check',
    status: 200,
    response: c.HealthResponseSchema,
    public: true,
  },

  {
    method: 'post',
    path: '/users',
    tag: 'Identity',
    summary: 'Register',
    body: c.RegisterRequestSchema,
    status: 201,
    response: c.TokenResponseSchema,
    public: true,
  },
  {
    method: 'get',
    path: '/users/me',
    tag: 'Identity',
    summary: 'Current user',
    status: 200,
    response: c.UserResponseSchema,
  },
  {
    method: 'patch',
    path: '/users/me',
    tag: 'Identity',
    summary: 'Update name or timezone',
    body: c.UpdateMeRequestSchema,
    status: 200,
    response: c.UserResponseSchema,
  },
  {
    method: 'put',
    path: '/users/me/password',
    tag: 'Identity',
    summary: 'Change password',
    body: c.ChangePasswordRequestSchema,
    status: 204,
  },
  {
    method: 'post',
    path: '/sessions',
    tag: 'Identity',
    summary: 'Log in',
    body: c.LoginRequestSchema,
    status: 201,
    response: c.TokenResponseSchema,
    public: true,
  },
  {
    method: 'post',
    path: '/sessions/refresh',
    tag: 'Identity',
    summary: 'Exchange a refresh token for new tokens',
    body: c.RefreshRequestSchema,
    status: 200,
    response: c.TokenResponseSchema,
    public: true,
  },
  {
    method: 'get',
    path: '/sessions',
    tag: 'Identity',
    summary: 'List sessions',
    status: 200,
    response: z.array(c.SessionResponseSchema),
  },
  { method: 'delete', path: '/sessions/current', tag: 'Identity', summary: 'Log out', status: 204 },
  {
    method: 'delete',
    path: '/sessions/{id}',
    tag: 'Identity',
    summary: 'Revoke a session',
    status: 204,
  },

  {
    method: 'get',
    path: G,
    tag: 'Goals',
    summary: 'List goals',
    query: c.GoalListQuerySchema,
    status: 200,
    response: z.array(goal),
  },
  {
    method: 'post',
    path: G,
    tag: 'Goals',
    summary: 'Create a goal',
    body: c.CreateGoalRequestSchema,
    status: 201,
    response: goal,
  },
  {
    method: 'patch',
    path: G,
    tag: 'Goals',
    summary: 'Reorder goals',
    body: c.ReorderRequestSchema,
    status: 204,
  },
  {
    method: 'get',
    path: `${G}/{id}`,
    tag: 'Goals',
    summary: 'Get a goal',
    status: 200,
    response: goal,
  },
  {
    method: 'put',
    path: `${G}/{id}`,
    tag: 'Goals',
    summary: 'Replace a goal',
    body: c.ReplaceGoalRequestSchema,
    query: conflict,
    status: 200,
    response: goal,
  },
  {
    method: 'patch',
    path: `${G}/{id}`,
    tag: 'Goals',
    summary: 'Update or move a goal',
    body: c.PatchGoalRequestSchema,
    query: conflict,
    status: 200,
    response: goal,
  },
  {
    method: 'delete',
    path: `${G}/{id}`,
    tag: 'Goals',
    summary: 'Delete a goal',
    query: c.DeleteGoalQuerySchema,
    status: 204,
  },
  {
    method: 'get',
    path: `${G}/{id}/tree`,
    tag: 'Goals',
    summary: 'Get a goal with everything below it',
    query: c.GoalTreeQuerySchema,
    status: 200,
    response: c.GoalTreeNodeSchema,
  },
  {
    method: 'post',
    path: `${G}/{id}/convert-to-task`,
    tag: 'Goals',
    summary: 'Turn an empty sub-goal into a task',
    status: 201,
    response: task,
  },

  {
    method: 'get',
    path: `${G}/{goalId}/tasks`,
    tag: 'Tasks',
    summary: "List a goal's tasks",
    query: c.GoalTasksQuerySchema,
    status: 200,
    response: z.array(task),
  },
  {
    method: 'post',
    path: `${G}/{goalId}/tasks`,
    tag: 'Tasks',
    summary: 'Create a task',
    body: c.CreateTaskRequestSchema,
    status: 201,
    response: task,
  },
  {
    method: 'patch',
    path: `${G}/{goalId}/tasks`,
    tag: 'Tasks',
    summary: "Reorder a goal's tasks",
    body: c.ReorderRequestSchema,
    status: 204,
  },
  {
    method: 'get',
    path: T,
    tag: 'Tasks',
    summary: 'Search tasks across goals',
    query: c.TaskSearchQuerySchema,
    status: 200,
    response: z.array(task),
  },
  {
    method: 'patch',
    path: T,
    tag: 'Tasks',
    summary: 'Move several tasks to another goal',
    body: c.BulkReassignRequestSchema,
    query: conflict,
    status: 200,
    response: z.array(task),
  },
  {
    method: 'post',
    path: T,
    tag: 'Tasks',
    summary: 'Create a task, with or without a goal',
    body: c.CreateAnyTaskRequestSchema,
    status: 201,
    response: task,
  },
  {
    method: 'get',
    path: '/reflect/commit/schedule',
    tag: 'Schedule',
    summary: 'Scheduled tasks, deadlines and repeats in a range of local dates',
    query: c.ScheduleQuerySchema,
    status: 200,
    response: c.CalendarResponseSchema,
  },
  {
    method: 'post',
    path: '/reflect/commit/schedule',
    tag: 'Schedule',
    summary: 'Put a task on a day, at a time or all day',
    body: c.CreateScheduledTaskRequestSchema,
    status: 201,
    response: c.ScheduledTaskResponseSchema,
  },
  {
    method: 'patch',
    path: '/reflect/commit/schedule/{id}',
    tag: 'Schedule',
    summary: 'Move a scheduled task',
    body: c.PatchScheduledTaskRequestSchema,
    status: 200,
    response: c.ScheduledTaskResponseSchema,
  },
  {
    method: 'delete',
    path: '/reflect/commit/schedule/{id}',
    tag: 'Schedule',
    summary: 'Take a task off the calendar',
    status: 204,
  },
  {
    method: 'get',
    path: `${T}/{taskId}`,
    tag: 'Tasks',
    summary: 'Get a task',
    status: 200,
    response: task,
  },
  {
    method: 'put',
    path: `${T}/{taskId}`,
    tag: 'Tasks',
    summary: 'Replace a task',
    body: c.ReplaceTaskRequestSchema,
    query: conflict,
    status: 200,
    response: task,
  },
  {
    method: 'patch',
    path: `${T}/{taskId}`,
    tag: 'Tasks',
    summary: 'Update or reassign a task',
    body: c.PatchTaskRequestSchema,
    query: conflict,
    status: 200,
    response: task,
  },
  { method: 'delete', path: `${T}/{taskId}`, tag: 'Tasks', summary: 'Delete a task', status: 204 },
  {
    method: 'post',
    path: `${T}/{taskId}/convert-to-goal`,
    tag: 'Tasks',
    summary: 'Turn a task into a sub-goal containing it',
    status: 201,
    response: goal,
  },

  {
    method: 'get',
    path: `${T}/{taskId}/completions`,
    tag: 'Completions',
    summary: 'History of a recurring task',
    query: c.CompletionListQuerySchema,
    status: 200,
    response: c.CompletionListResponseSchema,
  },
  {
    method: 'post',
    path: `${T}/{taskId}/completions`,
    tag: 'Completions',
    summary: 'Mark a recurring task done on a day',
    body: c.CreateCompletionRequestSchema,
    status: 201,
    response: c.CompletionResponseSchema,
  },
  {
    method: 'delete',
    path: `${T}/{taskId}/completions/{date}`,
    tag: 'Completions',
    summary: 'Undo a completion',
    status: 204,
  },
];

function jsonSchema(schema: z.ZodType, io: 'input' | 'output'): Record<string, unknown> {
  const { $schema: _dialect, ...rest } = z.toJSONSchema(schema, {
    io,
    unrepresentable: 'any',
    reused: 'inline',
  });
  return rest;
}

function queryParameters(schema: z.ZodType) {
  const json = jsonSchema(schema, 'input') as {
    properties?: Record<string, unknown>;
    required?: string[];
  };
  return Object.entries(json.properties ?? {}).map(([name, s]) => ({
    name,
    in: 'query',
    required: json.required?.includes(name) ?? false,
    schema: s,
  }));
}

/** Builds the OpenAPI document from the same Zod schemas the API validates with. */
export function buildOpenApiDocument() {
  const paths: Record<string, Record<string, unknown>> = {};
  const schemas: Record<string, unknown> = {
    Error: jsonSchema(c.ErrorResponseSchema, 'output'),
  };

  for (const route of routes) {
    const pathParams = [...route.path.matchAll(/\{(\w+)\}/g)].map(([, name]) => ({
      name,
      in: 'path',
      required: true,
      schema: { type: 'string' },
    }));
    let responseSchema: unknown;
    if (route.response === c.GoalTreeNodeSchema) {
      // Recursive, so it needs a name to refer to itself by.
      schemas.GoalTreeNode = {
        type: 'object',
        description: 'A goal, plus its children.',
        properties: {
          ...(jsonSchema(goal.omit({ path: true }), 'output').properties as object),
          hasMoreChildren: { type: 'boolean' },
          children: { type: 'array', items: { $ref: '#/components/schemas/GoalTreeNode' } },
          tasks: { type: 'array', items: jsonSchema(task, 'output') },
        },
      };
      responseSchema = { $ref: '#/components/schemas/GoalTreeNode' };
    } else if (route.response) {
      responseSchema = jsonSchema(route.response, 'output');
    }

    (paths[route.path] ??= {})[route.method] = {
      tags: [route.tag],
      summary: route.summary,
      ...(route.public && { security: [] }),
      parameters: [...pathParams, ...(route.query ? queryParameters(route.query) : [])],
      ...(route.body && {
        requestBody: {
          required: true,
          content: { 'application/json': { schema: jsonSchema(route.body, 'input') } },
        },
      }),
      responses: {
        [route.status]: responseSchema
          ? { description: 'Success', content: { 'application/json': { schema: responseSchema } } }
          : { description: 'Success' },
        default: {
          description: 'Error',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
        },
      },
    };
  }

  return {
    openapi: '3.1.0',
    info: { title: 'lesfric API', version: '1.0.0' },
    servers: [{ url: '/api/v1' }],
    security: [{ bearerAuth: [] }],
    components: {
      securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
      schemas,
    },
    paths,
  };
}
