// Day 02 - 温度单位转换器
// 目标：
// 1. 读取选项：1 = 摄氏度转华氏度，2 = 华氏度转摄氏度，0 = 退出
// 2. 读取一个 double 数值并检查 scanf 是否成功
// 3. 选项 1：result = value * 9.0 / 5.0 + 32.0
// 4. 选项 2：result = (value - 32.0) * 5.0 / 9.0
// 5. 非法选项要提示错误，结果保留两位小数

#include <stdio.h>

int main(void) {
    int choise;
    double input;
    double result;
    printf("请输入操作代码\n");
    printf("1. 摄氏度 -> 华氏度\n");
    printf("2. 华氏度 -> 摄氏度\n");
    printf("0. 退出\n");

    if(scanf("%d", &choise) != 1){
        printf("输入错误，请输入正确选项\n");
        return 1;
    }
    if(choise == 0){
        printf("退出程序\n");
        return 1;
    }
    if(choise != 1 && choise != 2){
        printf("输入错误，请输入正确选项\n");
        return 1;
    }
    if(choise == 1){
        printf("请输入摄氏度\n");
        if(scanf("%lf", &input) != 1){
            printf("输入错误，请输入正确温度\n");
            return 1;
        }
        result = input * 9 / 5 + 32;

    }
    if(choise == 2) {
        printf("请输入华氏度\n");
        if(scanf("%lf", &input) != 1){
            printf("输入错误，请输入正确温度\n");
            return 1;
        }
        result = (input - 32) * 5 / 9;

    }
    printf("转换结果： %.2f\n", result);
    return 0;
}