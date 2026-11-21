#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

static int faulting_rename(const char *source, const char *destination) {
    const char *flag = getenv("PLANLOOM_TEST_ATOMIC_FAILURE_FILE");
    const char *filename = strrchr(destination, '/');
    if (flag != NULL && filename != NULL &&
        strcmp(filename + 1, "planloom-snapshot.html") == 0 && access(flag, F_OK) == 0) {
        errno = EXDEV;
        return -1;
    }
    return rename(source, destination);
}

// 让真实 JDK 从 rename 收到 EXDEV，只影响隔离服务中的快照目标文件。
__attribute__((used)) static struct {
    const void *replacement;
    const void *original;
} interpose __attribute__((section("__DATA,__interpose"))) = {
    (const void *)faulting_rename,
    (const void *)rename
};
