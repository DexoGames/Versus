import { useRef } from "react";
import { useNavigate } from "react-router-dom";
import { fillFriend } from "./friendView";
import { playWith } from "./party";
import { useAccountModule } from "./useAccount";

export function FriendsButton({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const latest = useRef(navigate);
  latest.current = navigate;
  useAccountModule((m) =>
    m.mountFriends(ref.current!, {
      app: "versus",
      view: (friend, box, close) =>
        void fillFriend(friend, box, (game) => {
          close();
          playWith(latest.current, friend, game);
        }),
    }),
  );
  return <div ref={ref} className={className} hidden />;
}
