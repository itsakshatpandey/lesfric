package dev.lesfric.feature.reach

import kotlinx.serialization.Serializable

// The shapes of packages/contracts/src/reach.ts. What is sent back to the server has exactly its
// fields, since it refuses any other.

@Serializable
data class Salary(val shown: String, val lakhMax: Double? = null)

@Serializable
data class Ask(val any: List<String>, val need: String, val quote: String? = null)

@Serializable
data class Fit(
    val level: String,
    val wants: String,
    val strengths: List<String> = emptyList(),
    val gaps: List<String> = emptyList(),
    val otherSkills: List<String> = emptyList(),
    val stale: Boolean = false,
)

@Serializable
data class Yc(val batch: String, val oneLiner: String)

@Serializable
data class JobHead(
    val id: String,
    val companyId: String? = null,
    val companyName: String,
    val origin: String,
    val alsoOn: List<String> = emptyList(),
    val place: String,
    val yc: Yc? = null,
    val title: String,
    val location: String,
    val url: String,
    val applyUrl: String,
    val postedAt: String? = null,
    val salary: Salary? = null,
    val asks: List<Ask>? = null,
    val verdict: String,
    val reasons: List<String> = emptyList(),
    val fit: Fit? = null,
    val stage: String,
    val appliedAt: String? = null,
    val followUpAt: String? = null,
    val firstSeenAt: String,
    val lastSeenAt: String,
    val closedAt: String? = null,
    val group: String? = null,
    val payLakh: Double? = null,
    val payBasis: String,
    val payNote: String? = null,
    val hasResume: Boolean = false,
    /** One of the companies wanted first. */
    val top: Boolean = false,
)

@Serializable
data class Job(
    val id: String,
    val companyId: String? = null,
    val companyName: String,
    val origin: String,
    val alsoOn: List<String> = emptyList(),
    val place: String,
    val yc: Yc? = null,
    val title: String,
    val location: String,
    val url: String,
    val applyUrl: String,
    val postedAt: String? = null,
    val salary: Salary? = null,
    val asks: List<Ask>? = null,
    val verdict: String,
    val reasons: List<String> = emptyList(),
    val fit: Fit? = null,
    val stage: String,
    val appliedAt: String? = null,
    val followUpAt: String? = null,
    val firstSeenAt: String,
    val lastSeenAt: String,
    val closedAt: String? = null,
    val group: String? = null,
    val payLakh: Double? = null,
    val payBasis: String,
    val payNote: String? = null,
    val hasResume: Boolean = false,
    /** One of the companies wanted first. */
    val top: Boolean = false,
    val description: String? = null,
    val note: String = "",
    val resume: Resume? = null,
) {
    val head
        get() = JobHead(
            id, companyId, companyName, origin, alsoOn, place, yc, title, location, url, applyUrl, postedAt, salary,
            asks, verdict, reasons, fit, stage, appliedAt, followUpAt, firstSeenAt, lastSeenAt, closedAt, group,
            payLakh, payBasis, payNote, hasResume, top,
        )
}

@Serializable
data class Link(val label: String = "", val url: String = "")

@Serializable
data class Contact(
    val firstName: String = "",
    val lastName: String = "",
    val email: String = "",
    val phone: String = "",
    val city: String = "",
    val links: List<Link> = emptyList(),
)

@Serializable
data class Education(val id: String, val school: String = "", val degree: String = "", val dates: String = "", val detail: String = "")

@Serializable
data class Bullet(val id: String, val text: String)

@Serializable
data class Item(
    val id: String,
    val kind: String,
    val title: String = "",
    val organisation: String = "",
    val subtitle: String = "",
    val dates: String = "",
    val stack: String = "",
    val bullets: List<Bullet> = emptyList(),
)

@Serializable
data class SkillGroup(val id: String, val group: String = "", val items: List<String> = emptyList())

@Serializable
data class SavedAnswer(val id: String, val question: String = "", val answer: String = "")

@Serializable
data class Profile(
    val contact: Contact = Contact(),
    val education: List<Education> = emptyList(),
    val items: List<Item> = emptyList(),
    val skills: List<SkillGroup> = emptyList(),
    val answers: List<SavedAnswer> = emptyList(),
)

@Serializable
data class Imported(val draft: Profile, val check: List<String> = emptyList())

@Serializable
data class Content(
    val contact: Contact,
    val education: List<Education> = emptyList(),
    val items: List<Item> = emptyList(),
    val skills: List<SkillGroup> = emptyList(),
)

@Serializable
data class Answer(
    val field: String? = null,
    val question: String,
    val answer: String? = null,
    val required: Boolean = false,
    val options: List<String> = emptyList(),
    val from: String? = null,
)

@Serializable
data class ResumeChange(val kind: String, val bulletId: String? = null, val before: String? = null, val after: String? = null)

@Serializable
data class Refused(val bulletId: String, val tried: String, val why: String)

@Serializable
data class Resume(
    val id: String,
    val content: Content,
    val changes: List<ResumeChange> = emptyList(),
    val refused: List<Refused> = emptyList(),
    val gaps: List<String> = emptyList(),
    val answers: List<Answer> = emptyList(),
    val pages: Int = 1,
    val lockedAt: String? = null,
    val jobDescription: String? = null,
    val general: Boolean = false,
    val notShown: List<String> = emptyList(),
)

@Serializable
data class Source(val kind: String)

@Serializable
data class Company(
    val id: String,
    val name: String,
    val group: String,
    val cadence: String,
    val payLakh: Double? = null,
    val payBasis: String,
    val payNote: String? = null,
    val source: Source,
    val careersUrl: String? = null,
    val enabled: Boolean,
    val favourite: Boolean,
    val lastCheckedAt: String? = null,
    val lastError: String? = null,
)

@Serializable
data class AddedCompany(val message: String? = null, val roles: Int = 0)

@Serializable
data class Added(val added: Int)

@Serializable
data class Skill(val name: String, val area: String, val after: String? = null)

@Serializable
data class Mark(val name: String, val level: String)

@Serializable
data class Skills(val skills: List<Skill> = emptyList(), val onResume: List<String> = emptyList(), val skillSet: List<Mark> = emptyList())

@Serializable
data class Summary(val added: Int = 0)

@Serializable
data class FirstLook(val read: Int, val total: Int)

@Serializable
data class Ai(val enabled: Boolean, val pausedUntil: String? = null, val error: String? = null, val waiting: Int = 0)

/** Text to take to a chat, and how many jobs it covers. */
@Serializable
data class Prompt(val prompt: String, val jobs: Int = 0)

@Serializable
data class Done(val done: Int)

@Serializable
data class ReachState(
    val checking: Boolean,
    val lastCheckAt: String? = null,
    val lastSummary: Summary? = null,
    val firstLook: FirstLook? = null,
    val notes: List<String> = emptyList(),
    val ai: Ai,
    val failing: Int = 0,
    val profileReady: Boolean = false,
)

@Serializable
data class RoleChoice(val jobId: String, val title: String)

@Serializable
data class Suggestion(
    val id: String,
    val company: String,
    val title: String? = null,
    val stage: String,
    val subject: String,
    val at: String,
    val choices: List<RoleChoice> = emptyList(),
)
