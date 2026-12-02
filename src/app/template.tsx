/** প্রতিবার পেজ বদলালে হালকা fade-in (শুধু opacity, তাই ভেতরের fixed popup-এ সমস্যা করে না)। */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-in">{children}</div>;
}
