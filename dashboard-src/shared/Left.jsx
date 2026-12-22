// The seconds a held answer can still be undone.
import { useEffect, useState } from "preact/hooks";

export const Left = ({ due }) => {
  const [, tick] = useState(0);
  useEffect(() => { const timer = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(timer); }, []);
  return <>{Math.max(0, Math.ceil((due - Date.now()) / 1000))} s</>;
};
