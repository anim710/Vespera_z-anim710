ALTER TABLE "users" ADD COLUMN "bio" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "website" text;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_bio_length" CHECK (char_length("users"."bio") <= 300);--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_website_format" CHECK ("users"."website" ~ '^https?://' and char_length("users"."website") <= 200);