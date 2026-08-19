import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  "https://ptvuoflfuychfxjtbdcs.supabase.co",
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB0dnVvZmxmdXljaGZ4anRiZGNzIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4NzA3MTAzNSwiZXhwIjoyMTAyNjQ3MDM1fQ.CNRt4LI9v4di8kdhsHOe_WJntQ_NBA51-O0uPAuGJw8"
);

const userId = "19d3970e-ae2a-473e-8e13-e6451b7b2b9b";

const { data, error } =
  await supabase.auth.admin.updateUserById(
    userId,
    {
      app_metadata: {
        role: "admin"
      }
    }
  );

if (error) {
  console.error("Error:", error);
} else {
  console.log("User is now admin!");
  console.log(data.user);
}