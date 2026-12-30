# Day 01 学习日志

日期：2026-12-30

## 已跑通的程序

- 文件：`c_firstDay.c`
- 运行结果：`Hello, World`
- 程序退出码：`0`

## 故障实验

每次只制造一个错误，记下第一条报错，修复后再运行。

### 1. 删掉分号

- 第一次错误原文：`c_firstDay.c:4:29: error: expected ';' after expression`
- 报错说的是哪一行：第 4 行，`printf(...)` 后面缺分号
- 怎么修：在 `printf("Hello, World\n")` 后面加英文分号 `;`
- 修复后结果：重新输出 `Hello, World`，退出码 `0`

### 2. 写错文件名

- 第一次错误原文：`clang: error: no such file or directory: 'c_fristDay.c'`
- 为什么会出错：文件名错误
- 怎么修：把 `c_fristDay.c` 改成真实存在的 `c_firstDay.c`
- 修复后结果：编译成功并正常运行

### 3. 删掉或写错 main

- 第一次错误原文：删除 `main` 函数外壳后，编译器报 `expected parameter declarator`、`expected identifier or '('` 等错误
- 这是编译阶段还是链接阶段：把 `printf` 和 `return` 放到函数外，是**编译阶段**报错；如果只把 `main` 拼成 `mian` 并保留函数，则是`链接阶段`报 `Undefined symbols: "_main"`
- 怎么修：恢复正确的 `int main(void) { ... }` 函数外壳
- 修复后结果：重新输出 `Hello, World`，退出码 `0`

## 今天的一句话

今天我对“写代码 → 编译 → 运行”的理解：

我今天知道了：我写的 `.c` 文件是给人看的 C 源代码，电脑不能直接运行。先由编译器检查语法、把 C 翻译成机器能懂的目标代码；再由链接器把 `printf` 等用到的函数接好，最后生成可执行文件。运行时从 `main` 开始执行，每条语句末尾要写英文分号，`return 0` 表示程序正常结束。遇到报错时，我先看第一条 `error` 和它指出的文件名、行号，一次只改一个问题，再重新编译和运行。
