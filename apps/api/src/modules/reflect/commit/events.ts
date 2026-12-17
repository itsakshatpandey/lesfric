declare module '../../../shared/events/event-bus.js' {
  interface DomainEventMap {
    'commit.tasks.deleted': { userId: string; taskIds: string[] };
    'commit.tasks.reassigned': { userId: string; taskIds: string[]; toGoalId: string | null };
    'commit.goals.deleted': { userId: string; goalIds: string[] };
  }
}

export {};
