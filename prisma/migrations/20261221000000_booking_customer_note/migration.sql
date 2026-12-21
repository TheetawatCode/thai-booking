-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "customerNote" TEXT;

-- หมายเหตุยาวไม่เกิน 300 ตัวอักษร (char_length นับเป็นตัวอักษรจริง) เป็นด่านสุดท้ายต่อจาก Zod
ALTER TABLE "Booking" ADD CONSTRAINT booking_customer_note_length
  CHECK ("customerNote" IS NULL OR char_length("customerNote") <= 300);
