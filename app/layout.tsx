import type {Metadata} from 'next';
export const metadata:Metadata={title:'intellO · 为下一个十年跳动',description:'用自然语言分享创作与 Loop。',icons:{icon:'/favicon.svg'}};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="zh-CN"><body>{children}</body></html>}
