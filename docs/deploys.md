# Web deploys and rollback

Pushing a `web@x.y.z` tag builds an image and deploys it in these steps:

1. **Try the image.** Boots it next to an empty database and runs the smoke tests, a real sign-in included, before production is involved.
2. **Database check.** Compares the schema and data format of the last known-good image with the new one. If the old version could not run on them, the deploy stops here.
3. **Promote.** Moves the image tag the server pulls, then triggers the deploy, one replica at a time.
4. **Verify.** Waits until `/api/health/ready` reports the new version, runs the smoke tests again, then watches for a minute.
5. **Record or roll back.** A good image becomes `known-good`. A bad one is replaced by the previous image, and the run fails.

Steps 4 and 5 need the repository variable `DEPLOY_VERIFY_URL`, the public URL of the app. Without it, the workflow deploys and warns that nothing was verified. The secret `DEPLOY_PROBE_TOKEN` is optional and sent as an `x-deploy-probe` header, for an edge that filters traffic. Run **Check Production** to test both without deploying.

## Changing the schema safely

The old and new versions run side by side during a deploy, and a rollback puts the old one back. So a release may only add to the schema:

1. Add the new column or table, nullable or with a default. Push the schema, then deploy.
2. Remove the old column in a later release, once nothing reads it.

The same goes for what is stored, such as a new way of hashing passwords. A version that cannot read the new form would lock people out after a rollback:

1. Release a version that reads both forms but still writes the old one. In `tooling/github/deploy/data-format.json`, raise `reads`.
2. In a later release, start writing the new form and raise `writes` to match.

A deploy or rollback stops when the older version reads less than the newer one writes. The web image tests sign in against stored hashes, and fail when either number is not true.

A change that must break the old version needs a manual run of the deploy workflow with `allow_breaking_schema`. That run is not rolled back automatically.

## Updating the test runner

The orchestrator and the browser image belong together. Always change both to the same version in one step, also when going back. From the version with hidden tests on their own, they talk to each other in a new way: an old one with a new one gives an error on every run.

Set `BROWSER_IMAGE` of the orchestrator to an exact version, never to `:latest`. The orchestrator pulls that image at every start, and it can also restart itself, so `:latest` can change what grades the students without anyone deploying.

A new runner can judge the same hand-in differently, for example after an update of the browser. So compare it with the running one before it takes over:

1. **Deploy the web app first.** It hands out the hand-ins, and an older runner still understands it.
2. **Build:** run **Deploy Runner Orchestrator to Production** on the tag of the release with the step `build`.
3. **Set `BROWSER_IMAGE` to the new version, and save without a restart.** The running container keeps its old setting. Should it be deployed again by accident, both parts are new.
4. **Compare,** with the command below.
5. **Deploy:** run the same workflow with the step `deploy`. A run under way is finished first, or done again. What is waiting stays in the database and is picked up.

This runs the newest 50 hand-ins again with the new images and stores nothing. It waits while the runner has work of its own.

```bash
docker pull ghcr.io/tutlylabs/tutly-browser-runner:NEW
docker run --rm --name compare --cpus 0.5 --memory 512m \
  -v /var/run/docker.sock:/var/run/docker.sock --network container:runner-orchestrator \
  --env-file <(docker exec runner-orchestrator env) \
  -e BROWSER_IMAGE=ghcr.io/tutlylabs/tutly-browser-runner:NEW \
  ghcr.io/tutlylabs/tutly-runner-orchestrator:NEW \
  node --import tsx src/compare.ts 50
```

It prints one line for each hand-in, without names and code, and a summary: how many are the same, the time before and now, and the most memory.

A line with `DIFFERENT` names the run. Not every one is a fault of the runner:

- `missing` and `new` tests usually mean that the assignment was changed after the run.
- A project that loads data from the internet can pass once and fail once. Run it again before looking further.
- `fails now` with the same tests is what to look at.

After the update, hand in one solution that passes and one that fails, and look at `/health` of the runner.

## Languages for coding exercises

Each language needs its image on the server. The release of the runner builds them, but nothing pulls them by itself:

| Image               | Languages       |
| ------------------- | --------------- |
| `tutly-code-c`      | C, C++          |
| `tutly-code-java`   | Java            |
| `tutly-code-python` | Python          |
| `tutly-code-node`   | JavaScript, SQL |

```bash
docker pull ghcr.io/tutlylabs/tutly-code-python
```

The runner looks for new images every ten minutes and when it starts. The web app only offers what is there. After an update of the runner, pull the images again and restart it.

This measures every installed language on the server itself. It takes about a minute and stores nothing:

```bash
docker exec runner-orchestrator node --import tsx src/code/measure.ts
```

Code runs one at a time, next to the browser tests. `CODE_CPU_LIMIT` says how many processors it may use.

## Going back by hand

Run **Roll Back Production** with the service and the version to return to. For the runner, set `BROWSER_IMAGE` to the same version first.
