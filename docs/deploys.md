# Web deploys and rollback

Pushing a `web@x.y.z` tag builds an image and deploys it in these steps:

1. **Try the image.** Boots it next to an empty database and runs the smoke tests, before production is involved.
2. **Schema check.** Compares the database schema of the last known-good image with the new one. If the old version could not run on the new schema, the deploy stops here.
3. **Promote.** Moves the image tag the server pulls, then triggers the deploy, one replica at a time.
4. **Verify.** Waits until `/api/health/ready` reports the new version, runs the smoke tests again, then watches for a minute.
5. **Record or roll back.** A good image becomes `known-good`. A bad one is replaced by the previous image, and the run fails.

Steps 4 and 5 need the repository variable `DEPLOY_VERIFY_URL`, the public URL of the app. Without it, the workflow deploys and warns that nothing was verified. The secret `DEPLOY_PROBE_TOKEN` is optional and sent as an `x-deploy-probe` header, for an edge that filters traffic.

## Changing the schema safely

The old and new versions run side by side during a deploy, and a rollback puts the old one back. So a release may only add to the schema:

1. Add the new column or table, nullable or with a default. Push the schema, then deploy.
2. Remove the old column in a later release, once nothing reads it.

A change that must break the old version needs a manual run of the deploy workflow with `allow_breaking_schema`. That run is not rolled back automatically.

## Going back by hand

Run **Roll Back Production** with the service and the version to return to.
