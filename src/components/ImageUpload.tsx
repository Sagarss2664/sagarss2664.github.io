
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Image, Upload } from "lucide-react";
import { readFileAsDataURL } from "@/utils/imageUtils";
import { useToast } from "@/hooks/use-toast";
import { uploadImage } from "@/services/blobStorageService";

interface ImageUploadProps {
  defaultImage: string;
  onImageChange: (imageData: string) => void;
  isProfile?: boolean;
}

const ImageUpload: React.FC<ImageUploadProps> = ({
  defaultImage,
  onImageChange,
  isProfile = false,
}) => {
  const [previewUrl, setPreviewUrl] = useState<string>(defaultImage);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsLoading(true);

      // Check if it's an image
      if (!file.type.startsWith("image/")) {
        toast({
          title: "Invalid file type",
          description: "Please upload an image file",
          variant: "destructive",
        });
        return;
      }

      // Check file size (max 5MB)
      if (file.size > 5 * 1024 * 1024) {
        toast({
          title: "File too large",
          description: "Please upload an image smaller than 5MB",
          variant: "destructive",
        });
        return;
      }

      // Read file as data URL for immediate preview, then upload as-is
      const imageData = await readFileAsDataURL(file);
      const prefix = isProfile ? "profile" : "image";
      const blobUrl = await uploadImage(file, prefix);

      // Update the preview with local data URL for immediate feedback
      setPreviewUrl(imageData);

      // Pass the public Supabase Storage URL to the parent for saving
      onImageChange(blobUrl);

      toast({
        title: "Image uploaded",
        description: "Your image has been processed and stored successfully",
      });
    } catch (error) {
      console.error("Error processing image:", error);
      toast({
        title: "Error",
        description: "Failed to process or upload the image",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  return (
    <div className="flex flex-col items-center space-y-4">
      {previewUrl ? (
        <div className="relative w-full h-64 overflow-hidden rounded-lg glass-card group">
          <img
            src={previewUrl}
            alt="Uploaded image"
            className={`w-full h-full object-cover transition-all duration-500 ${isProfile ? 'profile-image hover:scale-105' : 'group-hover:scale-110'}`}
          />
          {/* Always-visible Change button overlay */}
          <div className="absolute bottom-2 right-2 z-10">
            <Button
              type="button"
              size="sm"
              className="bg-black/80 hover:bg-black border border-white/30 text-white"
              onClick={triggerFileInput}
              disabled={isLoading}
            >
              {isLoading ? (
                <>
                  <div className="animate-spin rounded-full h-3 w-3 border-b-2 border-white mr-2"></div>
                  Uploading...
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4 mr-2" />
                  Change Image
                </>
              )}
            </Button>
          </div>
        </div>
      ) : (
        <div 
          className="flex flex-col items-center justify-center w-full h-64 border-2 border-dashed border-white/20 rounded-lg cursor-pointer hover:bg-white/5 transition-colors"
          onClick={triggerFileInput}
        >
          {isLoading ? (
            <div className="flex flex-col items-center space-y-2">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-accent"></div>
              <p className="text-sm text-muted-foreground">Processing image...</p>
            </div>
          ) : (
            <>
              <Image className="w-12 h-12 mb-2 text-muted-foreground animate-pulse" />
              <p className="text-sm text-muted-foreground mb-2">Click to upload an image</p>
              <Button size="sm" disabled={isLoading} variant="outline" className="hover:bg-accent hover:text-white">
                <Upload className="w-4 h-4 mr-2" />
                Select Image
              </Button>
            </>
          )}
        </div>
      )}
      
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        className="hidden"
        accept="image/*"
        disabled={isLoading}
      />
    </div>
  );
};

export default ImageUpload;
