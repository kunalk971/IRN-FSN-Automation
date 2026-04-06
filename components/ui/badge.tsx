import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold tracking-wide",
  {
    variants: {
      variant: {
        default: "border-slate-700 bg-slate-800 text-slate-200",
        success: "border-emerald-500 bg-emerald-500 text-slate-950",
        warning: "border-orange-500 bg-orange-500 text-slate-950",
        destructive: "border-pink-500 bg-pink-500 text-slate-950"
      }
    },
    defaultVariants: {
      variant: "default"
    }
  }
);

type BadgeProps = React.HTMLAttributes<HTMLDivElement> &
  VariantProps<typeof badgeVariants>;

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props}>
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          variant === "success" && "bg-emerald-300",
          variant === "warning" && "bg-amber-300",
          variant === "destructive" && "bg-rose-300",
          (!variant || variant === "default") && "bg-slate-300"
        )}
      />
      <span>{props.children}</span>
    </div>
  );
}
