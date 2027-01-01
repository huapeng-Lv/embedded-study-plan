// Day 03 - 用函数计算数组元素总和

#include <stdio.h>

// TODO：定义 sum_array
// 返回值类型：int
// 参数：const int values[]，int n
// 函数内部：
//   1. int sum = 0;
//   2. 用 for 循环遍历 0 到 n-1
//   3. 每轮执行 sum += values[i];
//   4. return sum;

int sum_array(const int values[], int n) {
    int sum = 0;
    for (int i = 0; i < n; i++){
        sum += values[i];
    }
    return sum;
}

int main(void)
{
    int values[3] = {10, 20, 30};

    // TODO：调用 sum_array(values, 3)，并把返回值打印出来
    // 输出格式：sum = 60
    printf("sum = %d\n", sum_array(values,3));

    return 0;
}
