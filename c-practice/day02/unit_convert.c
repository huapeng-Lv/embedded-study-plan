// Day 02 - 温度单位转换器
// 目标：
// 1. 读取选项：1 = 摄氏度转华氏度，2 = 华氏度转摄氏度，0 = 退出
// 2. 读取一个 double 数值并检查 scanf 是否成功
// 3. 选项 1：result = value * 9.0 / 5.0 + 32.0
// 4. 选项 2：result = (value - 32.0) * 5.0 / 9.0
// 5. 非法选项要提示错误，结果保留两位小数

#include <stdio.h>

int main(void)
{
    int choice;
    double value;
    double result;

    printf("1. 摄氏度 -> 华氏度\n");
    printf("2. 华氏度 -> 摄氏度\n");
    printf("0. 退出\n");
    printf("请选择：");

    /* TODO 1：用 scanf 读取 choice，并检查返回值是不是 1 */
    if (scanf("%d", &choice) != 1) {
        printf("输入错误，请输入一个整数选项。\n");
        return 1; // 非法输入，退出程序
    }

    /* TODO 2：choice 为 0 时正常退出 */
    if (choice == 0) {
        printf("退出程序。\n");
        return 0; // 正常退出
    }

    /* TODO 3：检查 choice 是否为 1 或 2，不是就提示非法选项 */
    if (choice != 1 && choice != 2) {
        printf("非法选项，请选择 1 或 2。\n");
        return 1; // 非法选项，退出程序
    }

    /* TODO 4：提示并读取 value，检查 scanf("%lf", &value) 返回值 */
    printf("请输入一个温度值: ");
    if (scanf("%lf", &value) != 1) {
        printf("输入错误，请输入一个有效的温度值。\n");
        return 1; // 非法输入，退出程序
    }

    /* TODO 5：根据 choice 计算 result */
    if (choice == 1) {
        result = value * 9.0 / 5.0 + 32.0;
    } else {
        result = (value - 32.0) * 5.0 / 9.0;
    }

    /* TODO 6：保留两位小数输出 result */
    printf("转换结果: %.2f\n", result);

    return 0;
}
