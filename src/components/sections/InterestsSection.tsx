import { useState } from "react";
import { motion } from "framer-motion";
import {
  Code2,
  Monitor,
  BarChart,
  Brain,
  Infinity as InfinityIcon,
  Package,
  TestTube,
  Gamepad,
  Database,
  Key,
  Globe,
  Smartphone,
  Cloud,
  Server,
  Cpu,
  Bot,
  Palette,
  Camera,
  Music,
  Heart,
  BookOpen,
  Coffee,
  Lightbulb,
  Zap,
  Layers,
  Terminal,
  GitBranch,
  Shield,
  Sparkles,
  Plus,
  type LucideIcon,
} from "lucide-react";
import SectionHeading from "@/components/SectionHeading";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useTheme } from "@/contexts/ThemeContext";
import { useToast } from "@/components/ui/use-toast";
import EditControls from "@/components/EditControls";
import type { Interest } from "@/services/storageService";

const ICON_MAP: Record<string, LucideIcon> = {
  Code2,
  Monitor,
  BarChart,
  Brain,
  Infinity: InfinityIcon,
  Package,
  TestTube,
  Gamepad,
  Database,
  Key,
  Globe,
  Smartphone,
  Cloud,
  Server,
  Cpu,
  Bot,
  Palette,
  Camera,
  Music,
  Heart,
  BookOpen,
  Coffee,
  Lightbulb,
  Zap,
  Layers,
  Terminal,
  GitBranch,
  Shield,
  Sparkles,
};

const ICON_NAMES = Object.keys(ICON_MAP);
const DEFAULT_COLOR = "#9b87f5";

const getIcon = (name?: string): LucideIcon => ICON_MAP[name ?? ""] ?? Sparkles;

interface InterestsSectionProps {
  interests: Interest[];
  isAdmin?: boolean;
  onAddInterest?: (interest: Omit<Interest, "id">) => void;
  onUpdateInterest?: (interest: Interest) => void;
  onDeleteInterest?: (id: string) => void;
}

interface PillProps {
  interest: Interest;
  isDark: boolean;
}

const InterestPill: React.FC<PillProps> = ({ interest, isDark }) => {
  const Icon = getIcon(interest.icon);
  return (
    <div
      className="flex-shrink-0 rounded-[1.2rem] border backdrop-blur-md p-2 md:p-3 flex items-center gap-1 md:gap-3 min-w-[90px] md:min-w-[180px] h-[40px] md:h-[60px]"
      style={{
        backgroundColor: isDark ? "rgba(0,0,0,0.4)" : "rgba(26,31,44,0.9)",
        borderColor: isDark ? "rgba(255,255,255,0.1)" : "rgba(126,105,171,0.3)",
      }}
    >
      <div
        className="flex items-center justify-center w-6 h-6 md:w-10 md:h-10 rounded-full"
        style={{ backgroundColor: `${interest.color}30` }}
      >
        <span style={{ color: isDark ? interest.color : "#fff" }}>
          <Icon size={16} />
        </span>
      </div>
      <span className="text-[0.7rem] md:text-sm font-medium whitespace-nowrap truncate text-white">
        {interest.name}
      </span>
    </div>
  );
};

const InterestsSection: React.FC<InterestsSectionProps> = ({
  interests,
  isAdmin = false,
  onAddInterest,
  onUpdateInterest,
  onDeleteInterest,
}) => {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const { toast } = useToast();

  const [interestToEdit, setInterestToEdit] = useState<Interest | null>(null);
  const [interestToDelete, setInterestToDelete] = useState<Interest | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

  const [name, setName] = useState("");
  const [icon, setIcon] = useState<string>(ICON_NAMES[0]);
  const [color, setColor] = useState(DEFAULT_COLOR);
  const [sortOrder, setSortOrder] = useState<number>(0);

  const sortedInterests = [...interests].sort(
    (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
  );

  const half = Math.ceil(sortedInterests.length / 2);
  const row1 = sortedInterests.slice(0, half);
  const row2 = sortedInterests.slice(half);

  const resetForm = () => {
    setInterestToEdit(null);
    setName("");
    setIcon(ICON_NAMES[0]);
    setColor(DEFAULT_COLOR);
    setSortOrder(sortedInterests.length + 1);
  };

  const handleAddNew = () => {
    resetForm();
    setIsFormOpen(true);
  };

  const handleEdit = (interest: Interest) => {
    setInterestToEdit(interest);
    setName(interest.name);
    setIcon(ICON_MAP[interest.icon] ? interest.icon : ICON_NAMES[0]);
    setColor(interest.color || DEFAULT_COLOR);
    setSortOrder(interest.sort_order ?? 0);
    setIsFormOpen(true);
  };

  const handleDelete = (interest: Interest) => {
    setInterestToDelete(interest);
    setIsDeleteDialogOpen(true);
  };

  const handleConfirmDelete = () => {
    if (interestToDelete && onDeleteInterest) {
      onDeleteInterest(interestToDelete.id);
      toast({
        title: "Interest deleted",
        description: `"${interestToDelete.name}" removed.`,
      });
    }
    setIsDeleteDialogOpen(false);
    setInterestToDelete(null);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      ...(interestToEdit && { id: interestToEdit.id }),
      name,
      icon,
      color,
      sort_order: sortOrder,
    };

    if (interestToEdit && onUpdateInterest) {
      onUpdateInterest(payload as Interest);
      toast({ title: "Interest updated", description: `"${name}" updated.` });
    } else if (onAddInterest) {
      onAddInterest(payload);
      toast({ title: "Interest added", description: `"${name}" added.` });
    }

    setIsFormOpen(false);
    resetForm();
  };

  return (
    <section id="interests" className="py-16">
      <div className="container mx-auto">
        <SectionHeading title="Interests" subtitle="What I'm passionate about" />

        {isAdmin && onAddInterest && (
          <motion.div
            className="flex justify-center mb-8"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <Button onClick={handleAddNew}>
              <Plus className="mr-2 h-4 w-4" />
              Add Interest
            </Button>
          </motion.div>
        )}

        {isAdmin ? (
          <div className="max-w-6xl mx-auto px-4 flex flex-wrap gap-3 justify-center">
            {sortedInterests.length === 0 && (
              <p className="text-muted-foreground py-8">No interests yet.</p>
            )}
            {sortedInterests.map((interest) => (
              <div key={interest.id} className="relative group">
                <InterestPill interest={interest} isDark={isDark} />
                <div className="absolute -top-2 -right-2 opacity-0 group-hover:opacity-100 transition-opacity">
                  <EditControls
                    onEdit={() => handleEdit(interest)}
                    onDelete={() => handleDelete(interest)}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="max-w-6xl mx-auto px-4 space-y-2">
            {row1.length > 0 && (
              <MarqueeRow items={row1} direction="left" isDark={isDark} />
            )}
            {row2.length > 0 && (
              <MarqueeRow items={row2} direction="right" isDark={isDark} />
            )}
          </div>
        )}

        {/* Form dialog */}
        <Dialog open={isFormOpen} onOpenChange={(open) => {
          setIsFormOpen(open);
          if (!open) resetForm();
        }}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>
                {interestToEdit ? "Edit Interest" : "Add Interest"}
              </DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSave} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="interest-name">Name</Label>
                <Input
                  id="interest-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Web Development"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="interest-icon">Icon</Label>
                <Select value={icon} onValueChange={setIcon}>
                  <SelectTrigger id="interest-icon">
                    <SelectValue placeholder="Choose an icon" />
                  </SelectTrigger>
                  <SelectContent className="max-h-64">
                    {ICON_NAMES.map((iconName) => {
                      const I = ICON_MAP[iconName];
                      return (
                        <SelectItem key={iconName} value={iconName}>
                          <span className="inline-flex items-center gap-2">
                            <I size={16} />
                            {iconName}
                          </span>
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="interest-color">Color</Label>
                  <div className="flex gap-2 items-center">
                    <Input
                      id="interest-color"
                      type="color"
                      value={color}
                      onChange={(e) => setColor(e.target.value)}
                      className="w-16 h-10 p-1"
                    />
                    <Input
                      value={color}
                      onChange={(e) => setColor(e.target.value)}
                      placeholder="#9b87f5"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="interest-order">Sort order</Label>
                  <Input
                    id="interest-order"
                    type="number"
                    value={sortOrder}
                    onChange={(e) => setSortOrder(Number(e.target.value))}
                  />
                </div>
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => {
                  setIsFormOpen(false);
                  resetForm();
                }}>
                  Cancel
                </Button>
                <Button type="submit">Save</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Delete confirmation */}
        <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Are you sure?</AlertDialogTitle>
              <AlertDialogDescription>
                This will permanently delete
                <strong className="font-semibold">
                  {interestToDelete ? ` "${interestToDelete.name}"` : ""}
                </strong>.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleConfirmDelete}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>

      <style>
        {`
        @keyframes interests-marquee-left {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
        @keyframes interests-marquee-right {
          0% { transform: translateX(-50%); }
          100% { transform: translateX(0); }
        }
        `}
      </style>
    </section>
  );
};

interface MarqueeRowProps {
  items: Interest[];
  direction: "left" | "right";
  isDark: boolean;
}

const MarqueeRow: React.FC<MarqueeRowProps> = ({ items, direction, isDark }) => {
  const duration = Math.max(items.length * 5, 20);
  return (
    <div className="relative overflow-hidden">
      <div className="absolute left-0 top-0 h-full w-24 bg-gradient-to-r from-background to-transparent z-10" />
      <div className="absolute right-0 top-0 h-full w-24 bg-gradient-to-l from-background to-transparent z-10" />
      <div className="overflow-hidden py-2">
        <div
          className="flex gap-1 md:gap-4"
          style={{
            width: "max-content",
            animation: `interests-marquee-${direction} ${duration}s linear infinite`,
          }}
        >
          {[...items, ...items].map((interest, idx) => (
            <InterestPill
              key={`${interest.id}-${idx}`}
              interest={interest}
              isDark={isDark}
            />
          ))}
        </div>
      </div>
    </div>
  );
};

export default InterestsSection;
