import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from '@/app/App'
import { ArtifactBoot } from '@/app/ArtifactBoot'
import { attachFileStorage } from '@/app/boot'
import { startWebBoot } from '@/app/webBoot'
import { IN_ARTIFACT } from '@/platform/runtime'

// 网页版在渲染前读入数据；桌面版先接上数据文件存储，再由 ArtifactBoot 走启动流程（权限、数据文件、首次运行）。
if (IN_ARTIFACT) attachFileStorage()
else startWebBoot()

createRoot(document.getElementById('root')!).render(
  <StrictMode>{IN_ARTIFACT ? <ArtifactBoot /> : <App />}</StrictMode>,
)
