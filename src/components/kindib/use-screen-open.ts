import { useCallback, useEffect, useRef } from "react";

/** False once the screen is gone. A camera start that was still waiting asks this before it goes on. */
export function useScreenOpen() {
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);
  return useCallback(() => open.current, []);
}
