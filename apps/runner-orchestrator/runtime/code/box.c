/*
 * The first process of a container that runs code of students. It takes orders
 * on stdin, runs one program at a time as another user and answers on stdout.
 * It never knows what output is expected.
 *
 *   file <name length> <length>\n<name><bytes>
 *   run <user> <cpu ms> <wall ms> <memory kb> <output bytes>
 *       <arguments length> <input length>\n<arguments, each ends with 0><input>
 *   -> <exit code> <signal> <cpu ms> <wall ms> <memory kb> <reason>
 *      <stdout length> <stderr length>\n<stdout><stderr>
 *
 * User `b` builds in /work. User `r` can only read that, and starts in an empty
 * folder each time. No process and no file of a run is left when it answers.
 */
#define _GNU_SOURCE
#include <dirent.h>
#include <errno.h>
#include <fcntl.h>
#include <grp.h>
#include <poll.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/prctl.h>
#include <sys/resource.h>
#include <sys/stat.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>

/* Numbers that nobody else has: the limit on processes counts by user. */
#define BUILDER 61001
#define RUNNER 61000
#define MAX_PROCESSES 64
#define ERROR_BYTES (64 * 1024)
#define MAX_ARGUMENTS 64

static void die(const char *what) {
  fprintf(stderr, "box: %s: %s\n", what, strerror(errno));
  exit(70);
}

static void *need(size_t size) {
  void *memory = malloc(size + 1);
  if (!memory) die("memory");
  return memory;
}

static char *read_bytes(size_t length) {
  char *bytes = need(length);
  if (fread(bytes, 1, length, stdin) != length) exit(0);
  bytes[length] = 0;
  return bytes;
}

static long long now_ms(void) {
  struct timespec t;
  clock_gettime(CLOCK_MONOTONIC, &t);
  return t.tv_sec * 1000LL + t.tv_nsec / 1000000;
}

static void become(uid_t user) {
  if (setgroups(0, NULL) || setresgid(user, user, user) ||
      setresuid(user, user, user))
    die("change user");
}

static void wait_for(pid_t pid) {
  while (waitpid(pid, NULL, 0) < 0 && errno == EINTR) {
  }
}

/* Files belong to the user, who may have taken all rights from a folder. */
static void empty_folder(int folder) {
  DIR *list = fdopendir(folder);
  struct dirent *entry;
  if (!list) {
    close(folder);
    return;
  }
  while ((entry = readdir(list))) {
    if (!strcmp(entry->d_name, ".") || !strcmp(entry->d_name, "..")) continue;
    if (!unlinkat(dirfd(list), entry->d_name, 0)) continue;
    fchmodat(dirfd(list), entry->d_name, 0700, 0);
    int inner = openat(dirfd(list), entry->d_name,
                       O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
    if (inner >= 0) empty_folder(inner);
    unlinkat(dirfd(list), entry->d_name, AT_REMOVEDIR);
  }
  closedir(list);
}

/* As that user, so this program needs no rights over other users. */
static void stop_everything(uid_t user, const char *folder) {
  pid_t helper = fork();
  if (helper < 0) die("fork");
  if (!helper) {
    become(user);
    kill(-1, SIGKILL);
    if (folder) {
      int fd = open(folder, O_RDONLY | O_DIRECTORY | O_CLOEXEC);
      if (fd >= 0) empty_folder(fd);
    }
    _exit(0);
  }
  wait_for(helper);
}

/* What all processes of a user take right now. */
static void measure(uid_t user, long long *cpu_ms, long long *memory_kb) {
  static long ticks, page_kb;
  if (!ticks) {
    ticks = sysconf(_SC_CLK_TCK);
    page_kb = sysconf(_SC_PAGESIZE) / 1024;
  }
  *cpu_ms = *memory_kb = 0;
  DIR *all = opendir("/proc");
  struct dirent *entry;
  if (!all) return;
  while ((entry = readdir(all))) {
    if (entry->d_name[0] < '1' || entry->d_name[0] > '9') continue;
    char path[64], line[1024];
    struct stat info;
    snprintf(path, sizeof path, "/proc/%.20s/stat", entry->d_name);
    int fd = open(path, O_RDONLY | O_CLOEXEC);
    if (fd < 0) continue;
    ssize_t length = fstat(fd, &info) || info.st_uid != user
                         ? 0
                         : read(fd, line, sizeof line - 1);
    close(fd);
    if (length <= 0) continue;
    line[length] = 0;
    /* The name can hold anything, so count from the bracket behind it. */
    char *rest = strrchr(line, ')');
    unsigned long long user_t, system_t, gone_user, gone_system;
    long long resident;
    if (rest && sscanf(rest + 1,
                       " %*c %*d %*d %*d %*d %*d %*u %*u %*u %*u %*u %llu %llu "
                       "%llu %llu %*d %*d %*d %*d %*u %*u %lld",
                       &user_t, &system_t, &gone_user, &gone_system,
                       &resident) == 5) {
      *cpu_ms +=
          (user_t + system_t + gone_user + gone_system) * 1000 / ticks;
      *memory_kb += resident * page_kb;
    }
  }
  closedir(all);
}

static long out_of_memory_kills(void) {
  char text[512], *found;
  int fd = open("/sys/fs/cgroup/memory.events", O_RDONLY | O_CLOEXEC);
  if (fd < 0) return 0;
  ssize_t length = read(fd, text, sizeof text - 1);
  close(fd);
  if (length <= 0) return 0;
  text[length] = 0;
  found = strstr(text, "oom_kill ");
  return found ? atol(found + 9) : 0;
}

static void limit(int what, rlim_t value) {
  struct rlimit most = {value, value};
  setrlimit(what, &most);
}

static void start(uid_t user, char **arguments, long long cpu_ms, int in,
                  int out, int err) {
  static char *environment[] = {"PATH=/usr/bin:/bin:/opt/java/bin",
                                "LANG=C.UTF-8", "HOME=/box", "TMPDIR=/box",
                                "PYTHONDONTWRITEBYTECODE=1", NULL};
  int fd = open("/proc/self/oom_score_adj", O_WRONLY);
  if (fd >= 0) {
    if (write(fd, "1000", 4) < 0) _exit(70);
    close(fd);
  }
  if (setsid() < 0 || dup2(in, 0) < 0 || dup2(out, 1) < 0 || dup2(err, 2) < 0)
    _exit(70);
  if (user == BUILDER) {
    environment[2] = "HOME=/work";
    environment[3] = "TMPDIR=/work";
  }
  limit(RLIMIT_CORE, 0);
  limit(RLIMIT_CPU, cpu_ms / 1000 + 2);
  limit(RLIMIT_FSIZE, 32 * 1024 * 1024);
  limit(RLIMIT_NOFILE, 256);
  /* Fewer than the container may have, so that this program can still act. */
  limit(RLIMIT_NPROC, MAX_PROCESSES);
  limit(RLIMIT_STACK, 64 * 1024 * 1024);
  signal(SIGPIPE, SIG_DFL);
  become(user);
  if (chdir(user == BUILDER ? "/work" : "/box") ||
      prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0))
    _exit(70);
  execvpe(arguments[0], arguments, environment);
  dprintf(2, "%s: %s\n", arguments[0], strerror(errno));
  _exit(127);
}

struct stream {
  int fd;
  char *bytes;
  size_t length, most;
};

/* False when there is more than it may be. */
static int take(struct stream *from) {
  char extra[4096];
  for (;;) {
    size_t room = from->most - from->length;
    ssize_t got = room ? read(from->fd, from->bytes + from->length, room)
                       : read(from->fd, extra, sizeof extra);
    if (got > 0 && !room) return 0;
    if (got > 0) {
      from->length += got;
      continue;
    }
    if (got < 0 && errno == EINTR) continue;
    if (got == 0 || errno != EAGAIN) {
      close(from->fd);
      from->fd = -1;
    }
    return 1;
  }
}

static void run(void) {
  char who;
  long long cpu_ms, wall_ms, memory_kb;
  size_t output, arguments_length, input_length, given = 0;
  if (scanf(" %c %lld %lld %lld %zu %zu %zu", &who, &cpu_ms, &wall_ms,
            &memory_kb, &output, &arguments_length, &input_length) != 7 ||
      getchar() != '\n')
    die("order");
  uid_t user = who == 'b' ? BUILDER : RUNNER;
  char *text = read_bytes(arguments_length), *input = read_bytes(input_length);
  char *arguments[MAX_ARGUMENTS + 1];
  int count = 0;
  for (char *next = text; next < text + arguments_length && count < MAX_ARGUMENTS;
       next += strlen(next) + 1)
    arguments[count++] = next;
  arguments[count] = NULL;

  int in[2], out[2], err[2];
  if (pipe2(in, O_CLOEXEC) || pipe2(out, O_CLOEXEC) || pipe2(err, O_CLOEXEC))
    die("pipe");
  /* The user can open them by name too, as in open("/dev/stdin"). */
  if (fchmod(in[0], 0444) || fchmod(out[1], 0222) || fchmod(err[1], 0222))
    die("pipe");
  long kills = out_of_memory_kills();
  long long began = now_ms(), most_kb = 0, seen_cpu = 0;
  pid_t child = fork();
  if (child < 0) die("fork");
  if (!child) start(user, arguments, cpu_ms, in[0], out[1], err[1]);
  close(in[0]);
  close(out[1]);
  close(err[1]);
  fcntl(in[1], F_SETFL, O_NONBLOCK);
  fcntl(out[0], F_SETFL, O_NONBLOCK);
  fcntl(err[0], F_SETFL, O_NONBLOCK);
  struct stream answer = {out[0], need(output), 0, output};
  struct stream errors = {err[0], need(ERROR_BYTES), 0, ERROR_BYTES};

  const char *reason = "-";
  int status = 0, is_over = 0, to_child = in[1];
  struct rusage used = {0};
  while (!is_over) {
    struct pollfd wanted[3] = {{to_child, POLLOUT, 0},
                               {answer.fd, POLLIN, 0},
                               {errors.fd, POLLIN, 0}};
    if (given == input_length && to_child >= 0) {
      close(to_child);
      to_child = wanted[0].fd = -1;
    }
    poll(wanted, 3, 5);
    if (wanted[0].revents & POLLOUT) {
      ssize_t sent = write(to_child, input + given, input_length - given);
      if (sent > 0) given += sent;
    }
    if (wanted[0].revents & (POLLERR | POLLHUP)) given = input_length;
    if (wanted[1].revents && !take(&answer)) reason = "output";
    /* What is too much here is only left out. */
    if (wanted[2].revents) take(&errors);

    long long current_cpu, current_kb;
    measure(user, &current_cpu, &current_kb);
    if (current_kb > most_kb) most_kb = current_kb;
    if (current_cpu > seen_cpu) seen_cpu = current_cpu;
    if (*reason == '-') {
      if (current_kb > memory_kb) reason = "memory";
      if (current_cpu > cpu_ms || now_ms() - began > wall_ms) reason = "time";
    }
    if (*reason != '-') {
      stop_everything(user, NULL);
      while (wait4(child, &status, 0, &used) < 0 && errno == EINTR) {
      }
      is_over = 1;
    } else if (wait4(child, &status, WNOHANG, &used) == child) {
      is_over = 1;
    }
  }
  long long wall = now_ms() - began;

  stop_everything(user, user == RUNNER ? "/box" : NULL);
  while (waitpid(-1, NULL, 0) > 0 || errno == EINTR) {
  }
  if (to_child >= 0) close(to_child);
  if (answer.fd >= 0 && !take(&answer) && *reason == '-') reason = "output";
  if (errors.fd >= 0) take(&errors);
  if (answer.fd >= 0) close(answer.fd);
  if (errors.fd >= 0) close(errors.fd);
  if (*reason == '-' && out_of_memory_kills() > kills) reason = "memory";

  long long cpu = (used.ru_utime.tv_sec + used.ru_stime.tv_sec) * 1000LL +
                  (used.ru_utime.tv_usec + used.ru_stime.tv_usec) / 1000;
  if (seen_cpu > cpu) cpu = seen_cpu;
  if (used.ru_maxrss > most_kb) most_kb = used.ru_maxrss;
  if (*reason == '-' && cpu > cpu_ms) reason = "time";
  printf("%d %d %lld %lld %lld %s %zu %zu\n",
         WIFEXITED(status) ? WEXITSTATUS(status) : -1,
         WIFSIGNALED(status) ? WTERMSIG(status) : 0, cpu, wall, most_kb,
         reason, answer.length, errors.length);
  fwrite(answer.bytes, 1, answer.length, stdout);
  fwrite(errors.bytes, 1, errors.length, stdout);
  fflush(stdout);
  free(answer.bytes);
  free(errors.bytes);
  free(text);
  free(input);
}

static void write_file(void) {
  size_t name_length, length;
  if (scanf(" %zu %zu", &name_length, &length) != 2 || getchar() != '\n')
    die("order");
  char *name = read_bytes(name_length), *bytes = read_bytes(length);
  pid_t writer = fork();
  if (writer < 0) die("fork");
  if (!writer) {
    become(BUILDER);
    if (chdir("/work") || strchr(name, '/') || name[0] == '.') _exit(1);
    int fd = open(name, O_WRONLY | O_CREAT | O_TRUNC | O_NOFOLLOW, 0644);
    for (size_t done = 0; fd >= 0 && done < length;) {
      ssize_t sent = write(fd, bytes + done, length - done);
      if (sent <= 0) _exit(1);
      done += sent;
    }
    _exit(fd < 0);
  }
  wait_for(writer);
  free(name);
  free(bytes);
}

int main(void) {
  char order[8];
  signal(SIGPIPE, SIG_IGN);
  umask(022);
  puts("ready");
  fflush(stdout);
  while (scanf("%7s", order) == 1) {
    if (!strcmp(order, "file"))
      write_file();
    else if (!strcmp(order, "run"))
      run();
    else
      die(order);
  }
  return 0;
}
