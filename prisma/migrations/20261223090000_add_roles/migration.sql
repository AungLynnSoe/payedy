-- CreateTable
CREATE TABLE "Role" (
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "permissions" JSONB NOT NULL DEFAULT '[]',
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 100,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Role_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "StaffRole" (
    "email" TEXT NOT NULL,
    "roleKey" TEXT NOT NULL,
    "updatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StaffRole_pkey" PRIMARY KEY ("email")
);

-- CreateIndex
CREATE INDEX "StaffRole_roleKey_idx" ON "StaffRole"("roleKey");

-- AddForeignKey
ALTER TABLE "StaffRole" ADD CONSTRAINT "StaffRole_roleKey_fkey" FOREIGN KEY ("roleKey") REFERENCES "Role"("key") ON DELETE RESTRICT ON UPDATE CASCADE;


-- 最初から用意するロール（権限のキーは src/lib/permissions.js）
-- 教員: ユーザー管理以外のすべて / 管理者: すべて（管理者の権限は画面から変えられない）
INSERT INTO "Role" ("key", "name", "description", "permissions", "isSystem", "sortOrder", "updatedAt") VALUES
  ('student', '学生', '自分の支払い・情報だけを見る', '[]'::jsonb, true, 10, CURRENT_TIMESTAMP),
  ('teacher', '教員', '支払いの承認・コースや学生の管理', '["payments.approve","payments.view","courses.manage","students.manage","logs.view"]'::jsonb, true, 20, CURRENT_TIMESTAMP),
  ('admin',   '管理者', 'すべての操作（ユーザー管理・権限マスタを含む）', '["payments.approve","payments.view","courses.manage","students.manage","users.manage","logs.view"]'::jsonb, true, 30, CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;
