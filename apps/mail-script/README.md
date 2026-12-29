# lesfric Reach mail script (optional)

A Google Apps Script that runs in your own Google account. With it, Reach can suggest status
changes ("they asked for an interview") and add jobs from LinkedIn alert mails. lesfric gets no
access to your Gmail.

## What is sent, and where

Every hour, for mail from the last two days that matches **one of** these:

- from LinkedIn job alerts, Naukri or Indeed
- from Greenhouse, Lever, Ashby, Workday, HackerRank or CodeSignal
- any mail with "application", "interview" or "assessment" in the subject

the script sends the message id, sender, subject, date and the first 12,000 characters of its
plain text to `REACH_URL/api/v1/reach/mail`, and nowhere else. The last rule can catch mail that
has nothing to do with jobs; edit `QUERY` in `Code.gs` if you want it narrower.

lesfric reads the text to find a company and a status, and does not store the text. No status
changes until you accept the suggestion in Reach.

## Set up

This needs a deployed lesfric with `REACH_CRON_KEY` set (see `DEPLOY.md`).

1. Open <https://script.google.com>, make a new project, and paste in `Code.gs`.
2. **Project Settings → Script Properties**: add `REACH_URL` (your lesfric address) and
   `REACH_KEY` (the same value as `REACH_CRON_KEY`).
3. Choose `setup` in the toolbar and press **Run**. Google asks you to allow reading mail and
   calling an outside address.

To stop it, delete the trigger under **Triggers**.

## Not yet tested

It has not been run against a real mailbox. The layout of LinkedIn alert mails in particular is
assumed; mails that don't fit are skipped.
