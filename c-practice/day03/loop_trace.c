// Day 03 - 用打印和调试器观察循环
#include <stdio.h>

int main() {
    int values[3] = {10,20,30};
    int sum = 0;

    for(int i = 0; i < 3 ; i++){
        printf("i = %d,values[%d] = %d\n", i, i, values[i]);
        sum += values[i];
        printf("sum = %d\n", sum);
    }

    printf("total = %d\n", sum);

    return 0;
}
