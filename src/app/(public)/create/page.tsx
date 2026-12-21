import CreateStudio from '@/components/create/CreateStudio';
import { createClient } from "@/utils/supabase/server";
import { fetchModelDefaults } from "@/lib/modelDefaults";
import { fetchCustomModels } from "@/lib/customModels";
import { fetchModelPrices } from "@/lib/modelPricing";
import { verifyActiveSessionAccountAction } from "@/app/actions/validateEmail";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function CreateExpressStudioPage() {
  const supabase = await createClient();
  const [rows, customs, modelPrices, sessionCheck] = await Promise.all([
    fetchModelDefaults(supabase, true),
    fetchCustomModels(supabase, { publishedOnly: true, force: true }),
    fetchModelPrices(supabase, true),
    verifyActiveSessionAccountAction(),
  ]);

  return (
    <CreateStudio
      initialPublishedModels={rows}
      initialCustomModels={customs}
      initialModelPrices={modelPrices}
      initialVerifiedUser={sessionCheck.active ? sessionCheck.user : null}
    />
  );
}
