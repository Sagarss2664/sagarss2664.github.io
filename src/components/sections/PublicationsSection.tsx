import { useState } from "react";
import { motion } from "framer-motion";
import { Publication } from "@/services/storageService";
import SectionHeading from "@/components/SectionHeading";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { BookOpen, Building, ExternalLink, Plus, ChevronDown, ChevronUp } from "lucide-react";
import { format } from "date-fns";
import { useToast } from "@/components/ui/use-toast";
import EditControls from "@/components/EditControls";

interface PublicationsSectionProps {
  publications: Publication[];
  isAdmin?: boolean;
  onAddPublication?: (publication: Omit<Publication, "id">) => void;
  onUpdatePublication?: (publication: Publication) => void;
  onDeletePublication?: (id: string) => void;
}

const ABSTRACT_WORD_LIMIT = 40;

const truncateWords = (text: string, limit: number) => {
  const words = text.trim().split(/\s+/);
  if (words.length <= limit) return { truncated: text, isTruncated: false };
  return { truncated: words.slice(0, limit).join(" ") + "…", isTruncated: true };
};

const PublicationsSection: React.FC<PublicationsSectionProps> = ({
  publications,
  isAdmin = false,
  onAddPublication,
  onUpdatePublication,
  onDeletePublication,
}) => {
  const [publicationToEdit, setPublicationToEdit] = useState<Publication | null>(null);
  const [publicationToDelete, setPublicationToDelete] = useState<Publication | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [title, setTitle] = useState("");
  const [publisher, setPublisher] = useState("");
  const [date, setDate] = useState("");
  const [url, setUrl] = useState("");
  const [abstract, setAbstract] = useState("");
  const { toast } = useToast();

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const formatDate = (dateString: string) => {
    try {
      return format(new Date(dateString), "MMM yyyy");
    } catch {
      return dateString;
    }
  };

  const resetForm = () => {
    setPublicationToEdit(null);
    setTitle("");
    setPublisher("");
    setDate("");
    setUrl("");
    setAbstract("");
  };

  const handleEditPublication = (publication: Publication) => {
    setPublicationToEdit(publication);
    setTitle(publication.title);
    setPublisher(publication.publisher);
    setDate(publication.date);
    setUrl(publication.url || "");
    setAbstract(publication.abstract);
    setIsFormOpen(true);
  };

  const handleDeletePublication = (publication: Publication) => {
    setPublicationToDelete(publication);
    setIsDeleteDialogOpen(true);
  };

  const handleConfirmDelete = () => {
    if (publicationToDelete && onDeletePublication) {
      onDeletePublication(publicationToDelete.id);
      toast({
        title: "Publication deleted",
        description: `"${publicationToDelete.title}" has been deleted successfully.`,
      });
    }
    setIsDeleteDialogOpen(false);
    setPublicationToDelete(null);
  };

  const handleSavePublication = (e: React.FormEvent) => {
    e.preventDefault();

    const updatedPublication = {
      ...(publicationToEdit && { id: publicationToEdit.id }),
      title,
      publisher,
      date,
      url: url || undefined,
      abstract,
    };

    if (publicationToEdit && onUpdatePublication) {
      onUpdatePublication(updatedPublication as Publication);
      toast({
        title: "Publication updated",
        description: `"${title}" has been updated successfully.`,
      });
    } else if (onAddPublication) {
      onAddPublication(updatedPublication);
      toast({
        title: "Publication added",
        description: `"${title}" has been added successfully.`,
      });
    }

    setIsFormOpen(false);
    resetForm();
  };

  const handleAddPublication = () => {
    resetForm();
    setIsFormOpen(true);
  };

  const sortedPublications = [...publications].sort((a, b) => {
    return new Date(b.date).getTime() - new Date(a.date).getTime();
  });

  return (
    <section id="publications" className="py-16">
      <div className="container mx-auto">
        <SectionHeading
          title="Publications"
          subtitle="Research papers and articles I've authored."
        />

        {isAdmin && onAddPublication && (
          <motion.div
            className="flex justify-center mb-8"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <Button onClick={handleAddPublication}>
              <Plus className="mr-2 h-4 w-4" />
              Add Publication
            </Button>
          </motion.div>
        )}

        <div className="relative max-w-3xl mx-auto mt-8 pl-8 border-l-2 border-accent/30">
          {sortedPublications.length === 0 && !isAdmin && (
            <p className="text-muted-foreground text-center py-8">
              No publications to display yet.
            </p>
          )}

          {sortedPublications.map((pub, index) => (
            <motion.div
              key={pub.id}
              className="mb-10 relative"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: index * 0.1 }}
              viewport={{ once: true, margin: "-50px" }}
            >
              <div className="absolute -left-[2.15rem] bg-background border-2 border-accent rounded-full p-1">
                <BookOpen className="h-5 w-5 text-accent" />
              </div>

              <div className="glass-card rounded-lg p-6 ml-4 hover-glow">
                <div className="flex justify-between items-start gap-4">
                  <div className="flex-1 min-w-0">
                    <h3 className="text-xl font-bold">{pub.title}</h3>
                    <div className="flex items-center mb-2 text-sm text-accent">
                      <Building className="h-4 w-4 mr-2 flex-shrink-0" />
                      <span className="truncate">{pub.publisher}</span>
                    </div>
                    <div className="mb-3 text-sm text-muted-foreground">
                      {pub.date ? formatDate(pub.date) : ""}
                    </div>
                    {(() => {
                      const isExpanded = expandedIds.has(pub.id);
                      const { truncated, isTruncated } = truncateWords(pub.abstract, ABSTRACT_WORD_LIMIT);
                      return (
                        <>
                          <p className="text-muted-foreground mb-2 whitespace-pre-line">
                            {isExpanded ? pub.abstract : truncated}
                          </p>
                          {isTruncated && (
                            <button
                              type="button"
                              onClick={() => toggleExpanded(pub.id)}
                              className="inline-flex items-center text-xs text-muted-foreground hover:text-foreground transition-colors mb-4"
                            >
                              {isExpanded ? (
                                <>
                                  <ChevronUp className="h-3 w-3 mr-1" />
                                  Show less
                                </>
                              ) : (
                                <>
                                  <ChevronDown className="h-3 w-3 mr-1" />
                                  Show more
                                </>
                              )}
                            </button>
                          )}
                        </>
                      );
                    })()}

                    {pub.url && (
                      <Button
                        asChild
                        size="sm"
                        variant="outline"
                        className="mt-1"
                      >
                        <a
                          href={pub.url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <ExternalLink className="h-4 w-4 mr-2" />
                          View publication
                        </a>
                      </Button>
                    )}
                  </div>

                  {isAdmin && onUpdatePublication && onDeletePublication && (
                    <EditControls
                      onEdit={() => handleEditPublication(pub)}
                      onDelete={() => handleDeletePublication(pub)}
                    />
                  )}
                </div>
              </div>
            </motion.div>
          ))}
        </div>

        <Dialog open={isFormOpen} onOpenChange={(open) => {
          setIsFormOpen(open);
          if (!open) resetForm();
        }}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>
                {publicationToEdit ? "Edit Publication" : "Add New Publication"}
              </DialogTitle>
            </DialogHeader>

            <form onSubmit={handleSavePublication} className="space-y-4">
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="pub-title">Title</Label>
                  <Input
                    id="pub-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Publication title"
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="pub-publisher">Publication / Publisher</Label>
                  <Input
                    id="pub-publisher"
                    value={publisher}
                    onChange={(e) => setPublisher(e.target.value)}
                    placeholder="Journal, conference, or publisher"
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="pub-date">Publication Date</Label>
                  <Input
                    id="pub-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="pub-url">Publication URL (optional)</Label>
                  <Input
                    id="pub-url"
                    type="url"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://example.com/paper"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="pub-abstract">Abstract</Label>
                  <Textarea
                    id="pub-abstract"
                    value={abstract}
                    onChange={(e) => setAbstract(e.target.value)}
                    placeholder="Short summary of the publication"
                    rows={5}
                    required
                  />
                </div>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setIsFormOpen(false);
                    resetForm();
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit">Save Publication</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Are you sure?</AlertDialogTitle>
              <AlertDialogDescription>
                This will permanently delete the publication
                <strong className="font-semibold">
                  {publicationToDelete ? ` "${publicationToDelete.title}"` : ""}
                </strong>.
                This action cannot be undone.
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
    </section>
  );
};

export default PublicationsSection;
