'use client';

import { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { createEvent } from '@/app/actions';
import { ImageIcon, Upload, X } from 'lucide-react';

import PageHeader, { FORM_WIDTH } from '@/components/PageHeader';
// companyChoices: companies an NGO linked to a company card may create events for.
// Empty for everyone else, and the form is unchanged for them.
export default function CreateEventForm({ companyChoices = [] }) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [imagePreview, setImagePreview] = useState(null);
  const [imageFile, setImageFile] = useState(null);
  const fileInputRef = useRef(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    defaultValues: {
      title: '',
      description: '',
      date: '',
      location: '',
      capacity: '',
      companyId: '',
    },
  });

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const toBase64 = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  const clearImage = () => {
    setImageFile(null);
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const onSubmit = async (data) => {
    setIsSubmitting(true);
    try {
      let imageUrl = '';

      if (imageFile) {
        imageUrl = await toBase64(imageFile);
      }

      const formData = new FormData();
      formData.append('title', data.title);
      formData.append('description', data.description);
      
      const localDate = new Date(data.date);
      formData.append('date', localDate.toISOString());
      
      formData.append('location', data.location);
      if (data.capacity) formData.append('capacity', data.capacity);
      if (imageUrl) formData.append('imageUrl', imageUrl);
      if (companyChoices.length > 0) formData.append('companyId', data.companyId);

      // Calculate total duration in decimal hours
      const hrs = parseFloat(data.durationHours || 0);
      const mins = parseFloat(data.durationMinutes || 0);
      const totalDuration = hrs + (mins / 60);
      
      if (totalDuration < 0.5) {
        toast.error('Invalid Duration', { description: 'Duration must be at least 30 minutes.' });
        setIsSubmitting(false);
        return;
      }
      
      formData.append('durationHours', totalDuration.toString());

      const result = await createEvent(formData);

      if (result.success) {
        toast.success('Event Created', { description: 'The event has been created successfully.' });
        router.push('/events');
      } else {
        toast.error('Creation Failed', { description: result.message || 'An error occurred.' });
      }
    } catch (error) {
      toast.error('Creation Failed', { description: 'An unexpected error occurred.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={FORM_WIDTH}>
      <PageHeader title="Create New Event" />
      
      <Card className="w-full">
        <CardHeader>
          <CardTitle>Event Details</CardTitle>
          <CardDescription>
            Fill in the event information. Google Form link is required for registration.
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleSubmit(onSubmit)}>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="title">Event Title *</Label>
              <Input
                id="title"
                className="w-full"
                placeholder="Enter event title"
                {...register('title', { required: 'Title is required' })}
              />
              {errors.title && (
                <p className="text-sm text-red-500">{errors.title.message}</p>
              )}
            </div>
            
            {companyChoices.length > 0 && (
              <div className="space-y-2">
                <Label htmlFor="companyId">Company *</Label>
                <select
                  id="companyId"
                  className="w-full h-11 px-3 border rounded-md bg-white"
                  aria-describedby="companyId-help"
                  {...register('companyId', { required: 'Choose which company this event is for' })}
                >
                  <option value="">Choose a company</option>
                  {companyChoices.map((c) => (
                    <option key={c._id} value={c._id}>{c.name}</option>
                  ))}
                </select>
                <p id="companyId-help" className="text-sm text-gray-500">Only this company&apos;s team will see the event.</p>
                {errors.companyId && (
                  <p className="text-sm text-red-500">{errors.companyId.message}</p>
                )}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="description">Description *</Label>
              <textarea
                id="description"
                className="w-full min-h-[100px] px-3 py-2 border rounded-md"
                placeholder="Describe the event..."
                {...register('description', { required: 'Description is required' })}
              />
              {errors.description && (
                <p className="text-sm text-red-500">{errors.description.message}</p>
              )}
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="date">Date & Time *</Label>
                <Input
                  id="date"
                  type="text"
                  placeholder="e.g. 25 Oct 2026 10:00 AM"
                  className="w-full"
                  {...register('date', { 
                    required: 'Date and time are required',
                    validate: (value) => !isNaN(new Date(value).getTime()) || 'Invalid date format'
                  })}
                />
                {errors.date && (
                  <p className="text-sm text-red-500">{errors.date.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label>Duration *</Label>
                <div className="flex items-center gap-2">
                  <div className="flex-1 flex items-center gap-2">
                    <Input
                      id="durationHours"
                      type="number"
                      min="0"
                      className="w-full"
                      defaultValue="2"
                      {...register('durationHours', { required: 'Required', min: 0 })}
                    />
                    <span className="text-sm text-gray-500 font-medium">hrs</span>
                  </div>
                  <div className="flex-1 flex items-center gap-2">
                    <Input
                      id="durationMinutes"
                      type="number"
                      min="0"
                      max="59"
                      className="w-full"
                      defaultValue="0"
                      {...register('durationMinutes', { min: 0, max: 59 })}
                    />
                    <span className="text-sm text-gray-500 font-medium">mins</span>
                  </div>
                </div>
                {(errors.durationHours || errors.durationMinutes) && (
                  <p className="text-sm text-red-500">Please enter a valid duration (e.g. at least 30 mins)</p>
                )}
              </div>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="location">Location *</Label>
              <Input
                id="location"
                className="w-full"
                placeholder="Event location or venue"
                {...register('location', { required: 'Location is required' })}
              />
              {errors.location && (
                <p className="text-sm text-red-500">{errors.location.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="capacity">Capacity (optional)</Label>
              <Input
                id="capacity"
                type="number"
                className="w-full"
                placeholder="Maximum number of participants"
                {...register('capacity', {
                  min: { value: 1, message: 'Capacity must be at least 1' }
                })}
              />
              {errors.capacity && (
                <p className="text-sm text-red-500">{errors.capacity.message}</p>
              )}
            </div>


            {/* IMAGE UPLOAD FIELD */}
            <div className="space-y-2">
              <Label className="flex items-center gap-2">
                <ImageIcon className="w-4 h-4" />
                Event Image (optional)
              </Label>

              {!imagePreview ? (
                <div
                  className="w-full border-2 border-dashed border-gray-300 rounded-lg p-8 text-center cursor-pointer hover:border-gray-400 transition-colors"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="w-8 h-8 mx-auto mb-2 text-gray-500" />
                  <p className="text-sm text-gray-500">Click to upload image</p>
                  <p className="text-xs text-gray-500 mt-1">JPG, PNG, WEBP, GIF supported</p>
                </div>
              ) : (
                <div className="relative border rounded-lg overflow-hidden">
                  <img
                    src={imagePreview}
                    alt="Preview"
                    className="w-full h-48 object-cover"
                  />
                  <button
                    type="button"
                    onClick={clearImage}
                    aria-label="Remove image"
                    className="absolute top-2 right-2 bg-black bg-opacity-60 text-white rounded-full p-1 hover:bg-opacity-80"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={handleImageChange}
              />
            </div>
          </CardContent>
          <CardFooter className="mt-6 flex flex-col sm:flex-row justify-between gap-3">
            <Button 
              type="button" 
              variant="outline" 
              onClick={() => router.back()}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button 
              type="submit" 
              disabled={isSubmitting}
              className="w-full sm:w-auto"
            >
              {isSubmitting ? 'Creating...' : 'Create Event'}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}