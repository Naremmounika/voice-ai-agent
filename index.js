const express = require("express");
const cors = require("cors");
const { createClient } = require("@supabase/supabase-js");

const app = express();

app.use(cors());
app.use(express.json());

const supabase = createClient(
  "https://xeoktuzqyygvshquwfoy.supabase.co",
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inhlb2t0dXpxeXlndnNocXV3Zm95Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY4MzQyMzMsImV4cCI6MjA5MjQxMDIzM30.Md8zMiXK87ZQFvMNuG1TctrcbGWQ0SYdMgWAUiWaoNQ"
);



app.get("/", (req, res) => {
  res.send("Voice AI Agent Running");
});

app.listen(3000, () => {
  console.log("Server started on port 3000");
});

function extractDoctor(text) {
  const doctors = ["cardiologist", "dermatologist", "neurologist", "orthopedic"];
  return doctors.find(d => text.includes(d)) || null;
}

function extractDate(text) {
  if (text.includes("today")) return "today";
  if (text.includes("tomorrow")) return "tomorrow";
  if (text.includes("monday")) return "monday";
  if (text.includes("tuesday")) return "tuesday";
  if (text.includes("wednesday")) return "wednesday";
  if (text.includes("thursday")) return "thursday";
  if (text.includes("friday")) return "friday";
  return null;
}

function extractTime(text) {
  if (text.includes("10")) return "10 AM";
  if (text.includes("2")) return "2 PM";
  if (text.includes("4")) return "4 PM";
  return null;
}

let session = {};

app.post("/process", async (req, res) => {
  try {
    const rawText = req.body.text || "";
    const text = rawText.toLowerCase().trim().replace(/[.]/g, "");

    const doctorList = ["cardiologist", "dermatologist", "neurologist", "orthopedic"];

    const doctor = doctorList.find(d => text.includes(d));
    const date =
      text.includes("today") ? "today" :
      text.includes("tomorrow") ? "tomorrow" :
      text.includes("monday") ? "monday" :
      text.includes("tuesday") ? "tuesday" :
      text.includes("wednesday") ? "wednesday" :
      text.includes("thursday") ? "thursday" :
      text.includes("friday") ? "friday" : null;

    const time =
      text.includes("10") ? "10 AM" :
      text.includes("2") ? "2 PM" :
      text.includes("4") ? "4 PM" : null;

    let reply = "";

    // ---------------- BOOK FLOW ----------------
    if (text.includes("book")) {
      session.intent = "book";

      if (doctor) session.doctor = doctor;
      if (date) session.date = date;
      if (time) session.time = time;

      if (!session.doctor) {
        return res.json({ reply: "Which doctor would you like to book?" });
      }

      if (!session.date) {
        return res.json({ reply: `When should I book your ${session.doctor} appointment?` });
      }

      if (!session.time) {
        return res.json({ reply: "What time would you prefer? (10 AM, 2 PM, 4 PM)" });
      }

      const { data: conflict } = await supabase
        .from("appointments")
        .select("*")
        .eq("doctor", session.doctor)
        .eq("date", session.date)
        .eq("time", session.time);

      if (conflict && conflict.length > 0) {
        session = {};
        return res.json({ reply: "This slot is already booked. Try another time." });
      }

      const { error } = await supabase
        .from("appointments")
        .insert([
          {
            doctor: session.doctor,
            date: session.date,
            time: session.time,
            user_input: rawText
          }
        ]);

      session = {};

      if (error) {
        return res.json({ reply: "Booking failed. Please try again." });
      }

      return res.json({
        reply: `Done! Your appointment with ${doctor} is booked on ${date} at ${time}.`
      });
    }

    // ---------------- CANCEL ----------------
    if (text.includes("cancel")) {
      if (doctor) session.doctor = doctor;

      if (!session.doctor) {
        return res.json({ reply: "Which doctor's appointment do you want to cancel?" });
      }

      const { data: existing } = await supabase
        .from("appointments")
        .select("*")
        .eq("doctor", session.doctor)
        .limit(1)
        .single();

      if (!existing) {
        session = {};
        return res.json({ reply: "No appointment found to cancel." });
      }

      await supabase
        .from("appointments")
        .delete()
        .eq("id", existing.id);

      session = {};

      return res.json({
        reply: `Your ${doctor} appointment has been cancelled.`
      });
    }

    // ---------------- RESCHEDULE ----------------
    if (text.includes("reschedule")) {
      session.intent = "reschedule";

      if (doctor) session.doctor = doctor;
      if (date) session.newDate = date;
      if (time) session.newTime = time;

      if (!session.doctor) {
        return res.json({ reply: "Which doctor's appointment do you want to reschedule?" });
      }

      if (!session.newDate) {
        return res.json({ reply: `What new date for ${session.doctor}?` });
      }

      if (!session.newTime) {
        return res.json({ reply: "What new time? (10 AM, 2 PM, 4 PM)" });
      }

      const { data: existing } = await supabase
        .from("appointments")
        .select("*")
        .eq("doctor", session.doctor)
        .limit(1)
        .single();

      if (!existing) {
        session = {};
        return res.json({ reply: "No appointment found to reschedule." });
      }

      await supabase
        .from("appointments")
        .update({
          date: session.newDate,
          time: session.newTime
        })
        .eq("id", existing.id);

      session = {};

      return res.json({
        reply: `Rescheduled to ${session.newDate} at ${session.newTime}.`
      });
    }

    return res.json({
      reply: "You can say: book, cancel, or reschedule appointment."
    });

  } catch (err) {
    console.log(err);
    return res.json({ reply: "Server error occurred." });
  }
});