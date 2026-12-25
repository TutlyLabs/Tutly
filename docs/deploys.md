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

## Going back by hand

Run **Roll Back Production** with the service and the version to return to.
