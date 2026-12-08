ALTER TABLE "business_settings" ALTER COLUMN "name" SET DEFAULT 'My Business';--> statement-breakpoint
ALTER TABLE "business_settings" ADD COLUMN "hero_image_url" text;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "image_url" text;