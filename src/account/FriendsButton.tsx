import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { configured } from "./dexo-account-config.js";
import { fillFriend } from "./friendView";
import { playWith } from "./party";
import { loadAccount } from "./useAccount";

export function FriendsButton({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const latest = useRef(navigate);
  latest.current = navigate;
  useEffect(() => {
    if (!configured) return;
    let off = () => {};
    let gone = false;
    void loadAccount()
      .then((m) => {
        if (gone || !ref.current) return;
        off = m.mountFriends(ref.current, {
          app: "versus",
          view: (friend, box, close) =>
            void fillFriend(friend, box, (game) => {
              close();
              playWith(latest.current, friend, game);
            }),
        });
      })
      .catch(() => {});
    return () => {
      gone = true;
      off();
    };
  }, []);
  return configured ? <div ref={ref} className={className} hidden /> : null;
}
