"use client";

import { useState } from "react";
import { NetToggle, PostPreview, type Net, type PostItem } from "./post-preview";

export function ReadyPosts({ items }: { items: PostItem[] }) {
  const [net, setNet] = useState<Net>("x");
  return (
    <div className="grid grid-cols-1 gap-4">
      <NetToggle value={net} onChange={setNet} />
      <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-2">
        {items.map((i) => (
          <PostPreview key={i.key} item={i} net={net} />
        ))}
      </div>
    </div>
  );
}
