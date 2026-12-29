# Deploying to Cloud Run

One service serves the web app and the API. Data is in MongoDB Atlas, pictures in a Cloud Storage
bucket mounted as a folder. Run the commands from the repo root, in one terminal, so the
variables stay set.

## 1. Atlas (in the browser, cloud.mongodb.com)

1. Create a **Free** cluster: provider Google Cloud, region Iowa (us-central1) or the nearest
   US one offered.
2. **Database Access:** add a user with a long generated password, letters and digits only.
3. **Network Access:** add `0.0.0.0/0`. Cloud Run has no fixed address, so the password is what
   protects the database.
4. **Connect → Drivers:** note the host, like `cluster0.abcde.mongodb.net`.

## 2. Google Cloud project

Create a project at console.cloud.google.com, link a billing account to it, and add a $1 budget
alert under **Billing → Budgets & alerts** (an alert, not a cap).

```sh
gcloud auth login
read -p "Project ID: " PROJECT
gcloud config set project "$PROJECT"
gcloud services enable run.googleapis.com cloudbuild.googleapis.com \
  artifactregistry.googleapis.com secretmanager.googleapis.com storage.googleapis.com \
  compute.googleapis.com

REGION=us-central1
BUCKET="$PROJECT-lesfric-data"
NUMBER=$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')
SA="$NUMBER-compute@developer.gserviceaccount.com"
URL="https://lesfric-$NUMBER.$REGION.run.app"
```

## 3. Bucket and secrets

```sh
gcloud storage buckets create "gs://$BUCKET" --location="$REGION" \
  --uniform-bucket-level-access --public-access-prevention

read -p "Atlas user: " DBUSER
read -sp "Atlas password: " DBPASS; echo
read -p "Atlas host: " DBHOST
ATLAS="mongodb+srv://$DBUSER:$DBPASS@$DBHOST"

printf '%s' "$ATLAS/lesfric?retryWrites=true&w=majority" |
  gcloud secrets create mongo-url --data-file=-
openssl rand -base64 48 | tr -d '\n' | gcloud secrets create jwt-secret --data-file=-

for s in mongo-url jwt-secret; do
  gcloud secrets add-iam-policy-binding "$s" \
    --member="serviceAccount:$SA" --role=roles/secretmanager.secretAccessor
done
gcloud storage buckets add-iam-policy-binding "gs://$BUCKET" \
  --member="serviceAccount:$SA" --role=roles/storage.objectAdmin
gcloud projects add-iam-policy-binding "$PROJECT" \
  --member="serviceAccount:$SA" --role=roles/run.builder
```

## 4. Move your current data

Skip this to start empty. The local database must be running (`pnpm db:up`).

```sh
mongodump --uri="mongodb://localhost:27018/?directConnection=true" --db=lesfric --archive |
  mongorestore --uri="$ATLAS" --archive --nsExclude=lesfric.sessions

gcloud storage rsync -r apps/api/data "gs://$BUCKET"
```

The seeded `@dev.local` accounts have a password that is written in the README. Remove them from
Atlas, unless you keep real data in one of them:

```sh
docker compose exec mongo mongosh "$ATLAS/lesfric" \
  --eval 'db.users.deleteMany({ email: /@dev\.local$/ })'
```

## 5. Deploy

If you skipped step 4, use `REGISTRATION_ENABLED=true` here.

```sh
gcloud run deploy lesfric --source . --region "$REGION" --allow-unauthenticated \
  --execution-environment gen2 --cpu 1 --memory 1Gi --min-instances 0 --max-instances 1 \
  --add-volume "name=data,type=cloud-storage,bucket=$BUCKET,mount-options=implicit-dirs" \
  --add-volume-mount volume=data,mount-path=/mnt/data \
  --set-env-vars "CORS_ORIGIN=$URL,TRUST_PROXY_HOPS=1,REGISTRATION_ENABLED=false,ALBUM_DATA_DIR=/mnt/data/album,RECORD_DATA_DIR=/mnt/data/record" \
  --set-secrets MONGO_URL=mongo-url:latest,JWT_SECRET=jwt-secret:latest

curl "$URL/api/v1/health"   # {"status":"ok","db":"up"}
echo "$URL"
```

Answer **Y** if it asks to create an Artifact Registry repository.

If you started empty, register your account in the web app, then close sign-up:

```sh
gcloud run services update lesfric --region "$REGION" \
  --update-env-vars REGISTRATION_ENABLED=false
```

## 6. Keep only the latest image

```sh
cat > /tmp/cleanup.json <<'JSON'
[
  { "name": "delete-old", "action": { "type": "Delete" }, "condition": { "tagState": "any" } },
  { "name": "keep-latest", "action": { "type": "Keep" }, "mostRecentVersions": { "keepCount": 1 } }
]
JSON
gcloud artifacts repositories set-cleanup-policies cloud-run-source-deploy \
  --location="$REGION" --policy=/tmp/cleanup.json --no-dry-run
```

## 7. Android

```sh
pnpm --filter ./apps/web build:android-editor
cd apps/android
JAVA_HOME=~/android-studio/jbr ./gradlew installDebug -PapiUrl="$URL/api/v1"
```

If you had typed a server address in the app before, tap **Server** and clear it.

## Later

To ship a change, this keeps all the settings:

```sh
gcloud run deploy lesfric --source . --region us-central1
```

If something fails: `gcloud run services logs read lesfric --region us-central1 --limit 50`.

## Collect (automatic time tracking)

Off unless switched on. After deploying the code:

```sh
gcloud run services update lesfric --region us-central1 --project lesfric \
  --update-env-vars COLLECT_ENABLED=true
```

Then sign in from the Collect app on each device (see `../collect/README.md`). Its page is
`$URL/collect`. It adds the `collect_*` collections; raw activity there expires after 30 days.

## Reach (job search)

Finding and tracking jobs works as soon as the code is deployed; press **Check now**. The steps
below add hourly checks and the AI parts.

```sh
claude setup-token        # opens the browser, prints a one-year token
read -rsp "Token: " T; echo; printf '%s' "$T" | gcloud secrets create claude-token --project lesfric --data-file=-
openssl rand -hex 32 | tr -d '\n' | gcloud secrets create reach-cron-key --project lesfric --data-file=-
# give the service account secretAccessor on both, as for the other secrets
gcloud run services update lesfric --region us-central1 --project lesfric \
  --memory 2Gi --timeout 900 --update-env-vars REACH_AI_ENABLED=true \
  --update-secrets CLAUDE_CODE_OAUTH_TOKEN=claude-token:latest,REACH_CRON_KEY=reach-cron-key:latest
gcloud services enable cloudscheduler.googleapis.com --project lesfric
gcloud scheduler jobs create http reach-check --project lesfric --location us-central1 \
  --schedule "0 7-23 * * *" --time-zone Asia/Kolkata --attempt-deadline 900s --max-retry-attempts 0 \
  --http-method POST --uri "$URL/api/v1/reach/cron" \
  --headers "x-reach-key=$(gcloud secrets versions access latest --secret reach-cron-key --project lesfric)"
```

First thing to try afterwards: **Compare with my resume** on one job, which shows that the token
works from Cloud Run. If it doesn't, Reach still finds and tracks jobs, and the AI parts can run
from the laptop against the same database.

The token expires after a year. Reach says so on its status line; make a new one and add it with
`gcloud secrets versions add claude-token`.
