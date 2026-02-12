/**
 * Unit tests for DirectorySelector component
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { DirectorySelector } from './DirectorySelector';

// Mock fetch
global.fetch = jest.fn();

describe('DirectorySelector', () => {
  const mockOnPathSelected = jest.fn();
  const mockOnValidationError = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    (global.fetch as jest.Mock).mockClear();
  });

  it('renders with initial state', () => {
    render(
      <DirectorySelector
        selectedPath={null}
        onPathSelected={mockOnPathSelected}
        onValidationError={mockOnValidationError}
      />
    );

    expect(screen.getByLabelText('Directory path')).toBeInTheDocument();
    expect(screen.getByLabelText('Validate directory')).toBeInTheDocument();
    expect(screen.getByText('Export Directory Path')).toBeInTheDocument();
  });

  it('displays selected path when provided', () => {
    const testPath = '/test/path';
    render(
      <DirectorySelector
        selectedPath={testPath}
        onPathSelected={mockOnPathSelected}
        onValidationError={mockOnValidationError}
      />
    );

    const input = screen.getByLabelText('Directory path') as HTMLInputElement;
    expect(input.value).toBe(testPath);
  });

  it('updates input value on change', () => {
    render(
      <DirectorySelector
        selectedPath={null}
        onPathSelected={mockOnPathSelected}
        onValidationError={mockOnValidationError}
      />
    );

    const input = screen.getByLabelText('Directory path') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '/new/path' } });

    expect(input.value).toBe('/new/path');
  });

  it('disables validate button when input is empty', () => {
    render(
      <DirectorySelector
        selectedPath={null}
        onPathSelected={mockOnPathSelected}
        onValidationError={mockOnValidationError}
      />
    );

    const button = screen.getByLabelText('Validate directory');
    expect(button).toBeDisabled();
  });

  it('enables validate button when input has value', () => {
    render(
      <DirectorySelector
        selectedPath={null}
        onPathSelected={mockOnPathSelected}
        onValidationError={mockOnValidationError}
      />
    );

    const input = screen.getByLabelText('Directory path');
    fireEvent.change(input, { target: { value: '/test/path' } });

    const button = screen.getByLabelText('Validate directory');
    expect(button).not.toBeDisabled();
  });

  it('calls validation API on validate button click', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        data: { valid: true, errors: [], warnings: [] },
      }),
    });

    render(
      <DirectorySelector
        selectedPath={null}
        onPathSelected={mockOnPathSelected}
        onValidationError={mockOnValidationError}
      />
    );

    const input = screen.getByLabelText('Directory path');
    fireEvent.change(input, { target: { value: '/test/path' } });

    const button = screen.getByLabelText('Validate directory');
    fireEvent.click(button);

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/export/validate-directory', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ path: '/test/path' }),
      });
    });
  });

  it('displays success message on valid directory', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        data: { valid: true, errors: [], warnings: [] },
      }),
    });

    render(
      <DirectorySelector
        selectedPath={null}
        onPathSelected={mockOnPathSelected}
        onValidationError={mockOnValidationError}
      />
    );

    const input = screen.getByLabelText('Directory path');
    fireEvent.change(input, { target: { value: '/test/path' } });

    const button = screen.getByLabelText('Validate directory');
    fireEvent.click(button);

    await waitFor(() => {
      expect(screen.getByText('Directory is valid and writable')).toBeInTheDocument();
    });

    expect(mockOnPathSelected).toHaveBeenCalledWith('/test/path');
  });

  it('displays error message on invalid directory', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        data: { valid: false, errors: ['Directory does not exist'], warnings: [] },
      }),
    });

    render(
      <DirectorySelector
        selectedPath={null}
        onPathSelected={mockOnPathSelected}
        onValidationError={mockOnValidationError}
      />
    );

    const input = screen.getByLabelText('Directory path');
    fireEvent.change(input, { target: { value: '/invalid/path' } });

    const button = screen.getByLabelText('Validate directory');
    fireEvent.click(button);

    await waitFor(() => {
      expect(screen.getByText('Directory does not exist')).toBeInTheDocument();
    });

    expect(mockOnValidationError).toHaveBeenCalledWith('Directory does not exist');
  });

  it('handles validation on Enter key press', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        data: { valid: true, errors: [], warnings: [] },
      }),
    });

    render(
      <DirectorySelector
        selectedPath={null}
        onPathSelected={mockOnPathSelected}
        onValidationError={mockOnValidationError}
      />
    );

    const input = screen.getByLabelText('Directory path');
    fireEvent.change(input, { target: { value: '/test/path' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter', keyCode: 13 });

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalled();
    });
  });

  it('shows error when validating empty path', async () => {
    render(
      <DirectorySelector
        selectedPath={null}
        onPathSelected={mockOnPathSelected}
        onValidationError={mockOnValidationError}
      />
    );

    const input = screen.getByLabelText('Directory path');
    // Enter some text first to enable the button
    fireEvent.change(input, { target: { value: 'test' } });
    
    // Then clear it to just whitespace
    fireEvent.change(input, { target: { value: '   ' } });

    const button = screen.getByLabelText('Validate directory');
    
    // Button should be disabled for whitespace-only input
    expect(button).toBeDisabled();
  });

  it('handles network errors gracefully', async () => {
    (global.fetch as jest.Mock).mockRejectedValueOnce(new Error('Network error'));

    render(
      <DirectorySelector
        selectedPath={null}
        onPathSelected={mockOnPathSelected}
        onValidationError={mockOnValidationError}
      />
    );

    const input = screen.getByLabelText('Directory path');
    fireEvent.change(input, { target: { value: '/test/path' } });

    const button = screen.getByLabelText('Validate directory');
    fireEvent.click(button);

    await waitFor(() => {
      expect(screen.getByText('Network error')).toBeInTheDocument();
    });

    expect(mockOnValidationError).toHaveBeenCalledWith('Network error');
  });
});
