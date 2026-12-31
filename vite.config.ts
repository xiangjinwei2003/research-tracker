import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import path from 'node:path'

// 网页版的分包：首屏用到的依赖与代码各一个文件，弹层组件一个文件，其余共用代码一个文件，
// 每个分区与对话框单独一个文件，用到时载入。
const CHUNKS = [
  { name: 'vendor', tags: ['$initial' as const], test: /node_modules/, priority: 4 },
  { name: 'app', tags: ['$initial' as const], priority: 3 },
  { name: 'overlay', test: /node_modules[\\/]@ui-sdk/, priority: 2 },
  { name: 'common', minShareCount: 2, priority: 1 },
]

// `vite build --mode artifact`：桌面版。所有 JS、CSS、图片内联进一个 HTML，
// 再由 scripts/artifact-page.mjs 改成 Artifact 要求的页面格式（见 npm run build:artifact）。
export default defineConfig(({ mode }) => {
  const artifact = mode === 'artifact'
  return {
    plugins: [
      react(),
      tailwindcss(),
      ...(artifact ? [viteSingleFile({ removeViteModuleLoader: true })] : []),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    ...(artifact
      ? { publicDir: false as const, build: { outDir: 'dist-artifact', emptyOutDir: true } }
      : { build: { rolldownOptions: { output: { codeSplitting: { groups: CHUNKS } } } } }),
  }
})
