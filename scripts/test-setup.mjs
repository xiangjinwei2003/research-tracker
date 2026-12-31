// 单元测试固定用中文界面，断言里的文案不随本机语言变化。
Object.defineProperty(navigator, 'language', { value: 'zh-CN', configurable: true })
