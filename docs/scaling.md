# Running more than one web replica

The web app keeps no user state in memory: sessions are in signed cookies and the database, and files are in object storage. Any replica can answer any request.

## Several replicas on one server

`docker-compose.prod.yml` starts two web replicas behind a proxy. Set `WEB_REPLICAS` to change that. After building or pulling a new image, run:

```sh
COMPOSE_FILE=docker-compose.prod.yml ops/rolling/update.sh web
```

It starts one new replica, waits until it is healthy, stops an old one, and repeats. If the new one does not become healthy it is removed, and the running version is left alone.

What this gives you:

- **Releases without downtime.** An old replica reports not-ready, finishes its open requests, and only then stops.
- **A crash costs one replica**, not the site.
- **A second CPU core.** One Node process runs JavaScript on one core.

What it does not give you:

- **More capacity than the server has.** The database, workers and proxy share the same cores and memory. On two cores, more than two replicas only adds memory use.
- **Protection from losing the server**, its disk or its network.

Budget for it: each replica needs its own memory and its own database connections (10 by default). Keep replicas × 10, plus the workers, well under the database's `max_connections`. An update runs one extra replica for a moment.

## What the proxy needs

The labels in `docker-compose.prod.yml` are the reference.

- **An active check on `/api/health/ready`**, every few seconds. It takes a stopping replica out before it closes.
- **At least 30 seconds** between SIGTERM and killing the container.
- **A sticky cookie.** Not for sessions: it keeps a browser on one version during an update, so a page and its scripts match.
- **Retries only for connections that were never accepted**, so a write is never sent twice. Space them out, starting at 500 ms, and give up connecting after 1 second. After a crash, the proxy keeps sending pinned browsers to the dead replica until it notices, and this covers the gap.

Containers from separate deployments join the same pool if they carry the same router and service labels. That lets a hosting panel update each one on its own.

## What must stay a single instance

- **Test runner.** Its queue is in memory, and on start it requeues every running test, including those of another instance.
- **Video worker**, unless each instance has its own work directory. It clears that directory when it starts.

## Adding a second server

1. **Move the shared services to where both servers can reach them.** The database and cache go on one server over a private network, or to a managed service. Never expose them publicly. Until this is done, a second web server still depends on the first.
2. **Run the same image on the second server** with the same environment. The authentication secret in particular must match, or sessions break.
3. **Balance above the servers**, at the edge or on a load balancer, with a health check on `/api/health/ready`. Turn on session affinity.
4. **Deploy one server at a time.** The deploy workflow takes several webhooks and updates them in order, stopping at the first failure.
5. **Keep the test runner and video worker on one server**, away from the database if possible. They are the heaviest users of CPU.
6. **Restore a backup onto the second server once**, so moving the database there is a known procedure.
