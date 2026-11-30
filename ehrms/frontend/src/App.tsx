import { Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import Protected from "./components/Protected";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Patients from "./pages/Patients";
import PatientDetail, { MyRecord } from "./pages/PatientDetail";
import Doctors from "./pages/Doctors";
import Appointments from "./pages/Appointments";
import ConsultationForm from "./pages/ConsultationForm";
import ConsultationDetail from "./pages/ConsultationDetail";
import LabReports from "./pages/LabReports";

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Protected><Layout /></Protected>}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/patients" element={<Protected roles={["Admin", "Doctor", "Receptionist"]}><Patients /></Protected>} />
        <Route path="/patients/:id" element={<PatientDetail />} />
        <Route path="/my-record" element={<Protected roles={["Patient"]}><MyRecord /></Protected>} />
        <Route path="/doctors" element={<Doctors />} />
        <Route path="/appointments" element={<Appointments />} />
        <Route path="/consultations/new/:appointmentId" element={<Protected roles={["Doctor"]}><ConsultationForm /></Protected>} />
        <Route path="/consultations/:id" element={<Protected roles={["Admin", "Doctor", "Patient"]}><ConsultationDetail /></Protected>} />
        <Route path="/labs" element={<Protected roles={["Admin", "Doctor", "Patient"]}><LabReports /></Protected>} />
      </Route>
    </Routes>
  );
}
