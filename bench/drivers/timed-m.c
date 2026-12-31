#define main mperft_main
#include "MPerft/mperft.c"
#undef main
static uint64_t ns(void){struct timespec t;clock_gettime(CLOCK_MONOTONIC,&t);return 1000000000ULL*t.tv_sec+t.tv_nsec;}
int main(int argc,char **argv){
 init(0xA170EBA);hash_table=hash_create(0);task_pool=taskpool_create(0);bulk=true;nullmove=argc>1;
 char fen[512];unsigned d;
 while(scanf("%u %511[^\n]",&d,fen)==2){
    uint64_t t=ns();Board b;board_init(&b);board_set(&b,fen);
    uint64_t n=perft(&b,d);uint64_t elapsed=ns()-t;
    printf("%"PRIu64" %"PRIu64"\n",n,elapsed);
 }
}
