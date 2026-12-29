import type { ReachJob, ReachProfile, ReachResume } from '@lesfric/contracts';

/** What the extension needs to fill one application. It holds no login. */
export function pack(
  job: ReachJob,
  resume: ReachResume | null,
  profile: ReachProfile,
  pdf: { name: string; base64: string } | null,
  origin: string,
) {
  const content = resume?.content ?? profile;
  return {
    jobId: job.id,
    company: job.companyName,
    title: job.title,
    applyUrl: job.applyUrl,
    returnUrl: `${origin}/reach/jobs/${job.id}`,
    contact: content.contact,
    education: content.education,
    answers: [
      ...(resume?.answers ?? []),
      ...profile.answers.map((a) => ({
        field: null,
        question: a.question,
        answer: a.answer,
        options: [] as string[],
      })),
    ].filter((a) => a.answer),
    pdf,
    at: Date.now(),
  };
}
