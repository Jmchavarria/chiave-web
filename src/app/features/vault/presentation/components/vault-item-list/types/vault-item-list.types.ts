export interface VaultEmptyStateConfig {
  icon: string;
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
}

export interface VaultListActionsConfig {
  copy?: boolean;
  moveToFolder?: boolean;
  archive?: boolean;
  favorite?: boolean;
  unarchive?: boolean;
  restore?: boolean;
  moveToTrash?: boolean
  deletePermanent?: boolean;
}
