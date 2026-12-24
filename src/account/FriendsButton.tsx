import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { configured } from "./dexo-account-config.js";
import { fillFriend } from "./friendView";
import { playWith } from "./party";
import { loadAccount, useAccount } from "./useAccount";

export function FriendsButton({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const username = useAccount()?.username;
  const latest = useRef({ navigate, username });
  latest.current = { navigate, username };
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
              playWith(latest.current.navigate, friend, game, latest.current.username);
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
