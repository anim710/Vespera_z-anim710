"use client";

import {
  BarChart3,
  Bookmark,
  LayoutDashboard,
  LogOut,
  Settings,
  Shield,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DropdownMenu } from "radix-ui";
import { authClient } from "@/lib/auth-client";

type AccountMenuProps = {
  name: string;
  username: string;
  image: string | null;
  role: string;
};

const itemClass =
  "flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground";

function MenuLink({
  href,
  icon: Icon,
  children,
}: {
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <DropdownMenu.Item asChild className={itemClass}>
      <Link href={href}>
        <Icon className="size-4 text-muted-foreground" />
        {children}
      </Link>
    </DropdownMenu.Item>
  );
}

/** Avatar button opening the less-used links, so the header fits on a phone. */
export function AccountMenu({ name, username, image, role }: AccountMenuProps) {
  const router = useRouter();
  const canModerate = role === "moderator" || role === "admin";

  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger
        aria-label="Account"
        className="rounded-full ring-offset-2 ring-offset-background transition hover:ring-2 hover:ring-primary/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {image ? (
          <Image
            src={image}
            alt=""
            width={32}
            height={32}
            className="size-8 rounded-full object-cover"
          />
        ) : (
          <span
            aria-hidden
            className="grid size-8 place-items-center rounded-full bg-primary text-sm font-medium text-primary-foreground"
          >
            {name.trim().charAt(0).toUpperCase() || "?"}
          </span>
        )}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-50 grid min-w-56 gap-0.5 rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-xl shadow-black/5 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
        >
          <DropdownMenu.Label className="px-2.5 py-2">
            <span className="block truncate text-sm font-medium">{name}</span>
            <span className="block truncate text-xs text-muted-foreground">
              @{username}
            </span>
          </DropdownMenu.Label>
          <DropdownMenu.Separator className="my-1 h-px bg-border" />
          <MenuLink href={`/${username}`} icon={UserRound}>
            Profile
          </MenuLink>
          <MenuLink href="/dashboard" icon={LayoutDashboard}>
            Your posts
          </MenuLink>
          <MenuLink href="/dashboard/stats" icon={BarChart3}>
            Stats
          </MenuLink>
          <MenuLink href="/reading-list" icon={Bookmark}>
            Reading list
          </MenuLink>
          <MenuLink href="/settings" icon={Settings}>
            Settings
          </MenuLink>
          {canModerate && (
            <MenuLink href="/moderation" icon={ShieldCheck}>
              Moderation
            </MenuLink>
          )}
          {role === "admin" && (
            <MenuLink href="/admin" icon={Shield}>
              Admin
            </MenuLink>
          )}
          <DropdownMenu.Separator className="my-1 h-px bg-border" />
          <DropdownMenu.Item
            className={itemClass}
            onSelect={async () => {
              await authClient.signOut();
              router.refresh();
            }}
          >
            <LogOut className="size-4 text-muted-foreground" />
            Sign out
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
