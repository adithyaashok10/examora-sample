import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { FacultyExamEditorPage } from '../pages/FacultyExamEditorPage';
import { api } from '../services/api';

describe('Faculty Question Extracting Area - Image & Color Description Verification', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(window, 'alert').mockImplementation(() => {});
  });

  it('displays color-aware image descriptions in extraction review and persists faculty edits on import', async () => {
    vi.spyOn(api, 'getExam').mockResolvedValue({
      id: 55,
      title: 'Computer Networks',
      subject: 'CS-305',
      description: 'Topology analysis',
      faculty_id: 2,
      duration_minutes: 60,
      total_marks: 50,
      passing_marks: 20,
      max_attempts: 1,
      status: 'draft',
      accessibility_score: 90,
      questions_count: 0,
      created_at: '2026-12-01T10:00:00Z',
      updated_at: '2026-12-01T10:00:00Z',
    });
    vi.spyOn(api, 'getExamQuestions').mockResolvedValue([]);
    vi.spyOn(api, 'uploadDocument').mockResolvedValue({ document_id: 901 });

    const extractedQuestion = {
      question_number: 1,
      question_text: 'Analyze the network traffic graph shown below.',
      question_type: 'diagram',
      marks: 5,
      page_number: 1,
      source_type: 'native_text',
      extraction_confidence: 0.92,
      requires_manual_verification: true,
      is_verified: false,
      options: [],
      subquestions: [],
      image_found: true,
      image_url: '/uploads/extracted_images/net_graph.png',
      image_alt_text: 'Chart/graph visual (360x220 px) Colors present: red (45%), blue (32%), and green (23%) on a white background.',
      diagram_description: 'Visual Overview: Chart/graph visual. Color Recognition: red (45%), blue (32%), green (23%).',
      images: [
        {
          image_id: 'img_net_1',
          image_url: '/uploads/extracted_images/net_graph.png',
          page_number: 1,
          image_type: 'diagram',
          alt_text: 'Chart/graph visual (360x220 px) Colors present: red (45%), blue (32%), and green (23%) on a white background.',
          color_summary: 'Colors present: red (45%), blue (32%), and green (23%) on a white background.',
          detected_colors: ['red', 'blue', 'green'],
          color_details: [
            { color: 'red', percentage: 45, hex: '#dc1e1e' },
            { color: 'blue', percentage: 32, hex: '#1e5ae1' },
            { color: 'green', percentage: 23, hex: '#1eaf3c' },
          ],
          ocr_text: 'Throughput Mbps',
        },
      ],
    };

    vi.spyOn(api, 'getExtractedDocumentContent').mockResolvedValue({
      document_id: 901,
      extraction_status: 'completed',
      total_questions: 1,
      confidence_score: 0.92,
      requires_manual_verification: true,
      total_pages: 1,
      scanned_pages_count: 0,
      native_text_pages_count: 1,
      images_extracted_count: 1,
      ocr_applied: false,
      verification_pending_count: 1,
      questions: [extractedQuestion],
      structural_headings: ['Section A'],
    });

    const saveEditsSpy = vi.spyOn(api, 'updateExtractedContent').mockImplementation(async (_docId, qs) => ({
      document_id: 901,
      extraction_status: 'completed',
      total_questions: qs.length,
      confidence_score: 0.92,
      requires_manual_verification: false,
      questions: qs,
      structural_headings: ['Section A'],
    }));
    const applyImportSpy = vi.spyOn(api, 'applyExtractedContentToExam').mockResolvedValue({ added_count: 1 });

    const { container } = render(
      <MemoryRouter initialEntries={['/faculty/exams/55/edit']}>
        <Routes>
          <Route path="/faculty/exams/:examId/edit" element={<FacultyExamEditorPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue('Computer Networks')).toBeDefined();
    });

    // Trigger document upload
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const dummyPdf = new File(['%PDF-1.4'], 'network_exam.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [dummyPdf] } });
    fireEvent.click(screen.getByRole('button', { name: /Upload & Process Paper/i }));

    // Verify color badges and color summary appear in extracting area
    expect(await screen.findByText(/Detected Image Colors \(Color-Blind Recognition\)/i)).toBeDefined();
    expect(screen.getByText('red (45%)')).toBeDefined();
    expect(screen.getByText('blue (32%)')).toBeDefined();
    expect(screen.getByText('green (23%)')).toBeDefined();
    expect(screen.getByText('Throughput Mbps')).toBeDefined();

    // Verify faculty can edit image description & color breakdown to correct errors
    const altInput = screen.getByLabelText(/Image Description for Blind & Low-Vision Students/i) as HTMLTextAreaElement;
    const diagInput = screen.getByLabelText(/Detailed Visual & Color-Mapping Breakdown/i) as HTMLTextAreaElement;

    const fixedAlt = 'Line chart showing Packet Loss: Red solid curve = TCP, Blue dashed curve = UDP, Green dotted curve = QUIC.';
    const fixedDiag = 'TCP is represented by the Red solid curve peaking at 80%; UDP is Blue dashed; QUIC is Green dotted.';

    fireEvent.change(altInput, { target: { value: fixedAlt } });
    fireEvent.change(diagInput, { target: { value: fixedDiag } });

    // Save draft edits & verify question
    fireEvent.click(screen.getByRole('button', { name: /Save Draft Edits/i }));
    await waitFor(() => {
      expect(saveEditsSpy).toHaveBeenCalledWith(
        901,
        expect.arrayContaining([
          expect.objectContaining({
            image_alt_text: fixedAlt,
            diagram_description: fixedDiag,
          }),
        ])
      );
    });

    fireEvent.click(screen.getByRole('button', { name: /^Verify$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Import Verified Only \(1\)/i }));

    await waitFor(() => {
      expect(applyImportSpy).toHaveBeenCalledWith(
        901,
        expect.arrayContaining([
          expect.objectContaining({
            image_alt_text: fixedAlt,
            diagram_description: fixedDiag,
            is_verified: true,
          }),
        ])
      );
    });
  });
});
