// Day 03 - 学习打卡器 v0.1
// 输入若干学习分钟数，输入 -1 结束。
// 负数（除 -1 外）不统计；最后输出记录数、总分钟数、平均分钟数。

#include <stdio.h>

int main(void)
{
    int minutes;
    int count = 0;
    int total = 0;

    /*
     * TODO 1：用 while (1) 循环反复读取 minutes。
     *         如果 scanf("%d", &minutes) != 1，要提示错误并结束程序。
     *
     * TODO 2：如果 minutes == -1，用 break 结束循环。
     *
     * TODO 3：如果 minutes < 0，提示负数无效，并用 continue 跳过本轮。
     *
     * TODO 4：把 minutes 加到 total，并让 count 加 1。
     */

     while (1)
     {
        if(scanf("%d", &minutes)!= 1){
            printf("输入错误，请输入整数\n");
            return 1;
        }
        if(minutes == -1){
            break;
        }
        if(minutes < 0){
            printf("负数无效\n");
            continue;
        }
        total += minutes;
        count++;
     }
     

    /* TODO 5：输出 count 和 total。 */
    printf("记录数：%d\n", count);
    printf("总分钟数：%d\n", total);

    /*
     * TODO 6：如果 count > 0，用 (double)total / count 计算平均值，
     *         并以 %.2f 输出两位小数；否则输出“没有有效记录”。
     */
    if(count > 0){
        printf("平均分钟数：%.2f\n", (double)total / count);
    }else{
        printf("没有有效记录\n");
    }

    return 0;
}
