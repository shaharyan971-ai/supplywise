import { createTRPCReact } from "@trpc/react-query";
import type { AppRouter } from "@/server/api/root";

// Explicit type avoids "inferred type cannot be named" error in monorepo builds
type TRPCReact = ReturnType<typeof createTRPCReact<AppRouter>>;
export const trpc: TRPCReact = createTRPCReact<AppRouter>();
